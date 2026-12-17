#include "hardware.hpp"
#include "radio.hpp"
#include <algorithm>
#include <array>
#include <chrono>
#include <iostream>
#include <stdexcept>
using namespace std::chrono_literals;
using Clock=std::chrono::steady_clock;
std::string toHex(const std::vector<uint8_t>& v){
    static const char digits[]="0123456789abcdef";
    std::string hex;
    hex.reserve(2*v.size());
    for(auto c:v){hex.push_back(digits[c>>4]);hex.push_back(digits[c&15]);}
    return hex;
}
Hardware::Hardware(bool simulate):simulated(simulate) {
#ifdef PULSE_DEVICE
    if(!simulated)background=std::thread(&Hardware::worker,this);
#endif
}
Hardware::~Hardware() {
    {std::lock_guard<std::mutex> guard(lock);quit=true;cancel=true;}
    change.notify_one();
    if(background.joinable())background.join();
}
void Hardware::configure(int preset,bool nfc){
    if(preset<0||preset>6||(preset>=5&&nfc))throw std::invalid_argument("Invalid Cap combination");
    std::lock_guard<std::mutex> guard(lock);
    const bool reset=desired!=preset || (!tap&&!nfc);
    if(reset||(!preset&&!nfc)) {cancel=true;outbox.clear();}
    events.erase(std::remove_if(events.begin(),events.end(),[&](const HardwareEvent& e){
        if(e.type=="tx")return false;
        if(e.type=="nfc"||e.type=="tag")return !nfc;
        return !preset||desired!=preset;
    }),events.end());
    desired=preset;tap=nfc;generation++;
    if(simulated||!background.joinable()){
        const auto status=simulated?"ok":"CardputerZero hardware required";
        if(preset)events.push_back({"radio",status,{}});
        if(nfc)events.push_back({"nfc",status,{}});
    }
    change.notify_one();
}
void Hardware::send(const std::string& hex) {
    if(hex.size()!=76||hex.substr(0,8)!="504c5301"||hex.find_first_not_of("0123456789abcdef")!=std::string::npos)return;
    std::unique_lock<std::mutex> guard(lock);
    if(!desired)return;
    if(simulated){events.push_back({"tx",hex,{}});return;}
    if(!background.joinable()||outbox.size()>=6||std::find(outbox.begin(),outbox.end(),hex)!=outbox.end())return;
    outbox.push_back(hex);
    change.notify_one();
    if(hex.compare(8,2,"07")==0){
        // A LEAVE is followed immediately by a power-down request. Give it
        // and any preceding final ACK one bounded chance to reach the air.
        closing=true;
        change.wait_for(guard,1700ms,[this]{return !closing||quit;});
        closing=false;
    }
}
void Hardware::push(HardwareEvent e){
    std::lock_guard<std::mutex> guard(lock);
    if((e.type=="tag"||e.type=="nfc")&&!tap)return;
    if((e.type=="packet"||e.type=="radio")&&!desired)return;
    if(events.size()<32&&!cancel)events.push_back(std::move(e));
}
std::deque<HardwareEvent> Hardware::poll(){
    std::lock_guard<std::mutex> guard(lock);
    std::deque<HardwareEvent> q; q.swap(events);
    return q;
}
#ifdef PULSE_DEVICE
namespace {
std::vector<uint8_t> fromHex(const std::string& hex){
    std::vector<uint8_t> b;
    auto n=[](char x){return x<='9'?x-'0':x-'a'+10;};
    for(size_t i=0;i+1<hex.size();i+=2)b.push_back((n(hex[i])<<4)|n(hex[i+1]));
    return b;
}
}
// All physical SPI traffic is serialized here. A scan failure must never
// terminate a paired radio session or hang the LCD / input loop.
void Hardware::worker() {
    std::unique_ptr<CapPower> power;
    std::unique_ptr<Radio> radio;
    std::unique_ptr<Scanner> scanner;
    int band=0;
    unsigned seen=0;
    auto earliestTx=Clock::time_point{}, nextScan=earliestTx;
    std::array<std::deque<Clock::time_point>,7> airtime;
    while(!quit) {
        int wanted;
        bool wantNfc, changed, refresh=false;
        std::string tx;
        {
            std::unique_lock<std::mutex> guard(lock);
            if(!scanner&&!radio && seen==generation)change.wait(guard,[&]{return quit||seen!=generation;});
            if(quit)break;
            changed=seen!=generation;
            wanted=desired; wantNfc=tap;
            if(changed){seen=generation;refresh=cancel.exchange(false);}
            if(!changed&&radio&&!outbox.empty()&&Clock::now()>=earliestTx){
                tx=outbox.front();outbox.pop_front();
            }
        }
        if(changed) {
            // A close immediately followed by reopening the same profile can
            // collapse into one generation. Reacquire and acknowledge it.
            if(refresh){scanner.reset();radio.reset();}
            if(wanted!=band){
                radio.reset();
                if((wanted>=5)!=(band>=5)){scanner.reset();power.reset();}
                band=wanted;
            }
            if(!wantNfc)scanner.reset();
            if(!band&&!wantNfc){power.reset();continue;}
            if(band<5&&!power){
                try{power=openCap(cancel);}catch(const std::exception& e){
                    if(band)push({"radio",e.what(),{}});
                    if(wantNfc)push({"nfc",e.what(),{}});
                    continue;
                }
            }
            if(band&&!radio&&!cancel){
                try{
                    radio=band<5?openCc(band,cancel):openLoRa(band,cancel);
                    push({"radio","ok",{}});
                }catch(const std::exception& e){push({"radio",e.what(),{}});}
            }
            if(wantNfc&&!cancel){
                try{if(!scanner)scanner=openScanner(cancel);push({"nfc","ok",{}});}
                catch(const std::exception& e){push({"nfc",e.what(),{}});}
            }
            continue;
        }
        if(radio)try{
            if(!tx.empty()){
                auto& history=airtime.at(band);
                const auto now=Clock::now();
                while(!history.empty()&&now-history.front()>=1h)history.pop_front();
                // Cap traffic is opt-in. Bound retries and on-air time per session.
                if(history.size()>=(band<5?450u:600u))throw std::runtime_error("Radio airtime limit");
                history.push_back(now);
                radio->send(fromHex(tx));
                if(tx.compare(8,2,"07")==0){
                    std::lock_guard<std::mutex> guard(lock);
                    closing=false;change.notify_all();
                }
                earliestTx=Clock::now()+(band<5?300ms:120ms);
            }
            const auto bytes=radio->receive();
            if(bytes.size()==38&&bytes[0]==80&&bytes[1]==76&&bytes[2]==83&&bytes[3]==1){
                // The official CC1101 driver waits after TX before rearming RX.
                earliestTx=Clock::now()+(band<5?320ms:90ms);
                push({"packet",toHex(bytes),{}});
            }
        }catch(const std::exception& e){
            radio.reset();
            {std::lock_guard<std::mutex> guard(lock);closing=false;change.notify_all();}
            push({"radio",e.what(),{}});
        }
        if(scanner && Clock::now()>=nextScan && !cancel)try{
            const auto tag=scanner->poll();
            if(!tag.uid.empty())push({"tag",tag.uid,tag.ndef});
            nextScan=Clock::now()+105ms;
        }catch(const std::exception& e){scanner.reset();push({"nfc",e.what(),{}});}
        if(!radio&&scanner){
            std::unique_lock<std::mutex> guard(lock);
            change.wait_until(guard,nextScan,[&]{return quit||seen!=generation;});
        }
    }
}
#endif
