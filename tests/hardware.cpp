// Use the production worker with the two bus clients replaced by fixtures.
#include "hardware.hpp"
#include "radio.hpp"
#include <algorithm>
#include <atomic>
#include <chrono>
#include <deque>
#include <iostream>
#include <mutex>
#include <stdexcept>
#include <thread>
using namespace std::chrono_literals;
namespace {
std::atomic_int activeBand{0},power{0},scans{0},opens{0},sent{0};
std::atomic_bool failScan{false},badPower{false},failTx{false},hangStartup{false};
const std::string frame="504c530105"+std::string(66,'0');
const std::string leave="504c530107"+std::string(66,'0');
std::vector<std::string> traffic;
void require(bool ok,const std::string& why){
    if(!ok)throw std::runtime_error(why);
}
struct Power final:CapPower {
    Power(){require(++power==1,"Two power owners");}
    ~Power()override{--power;}
};
struct Reader final:Scanner {
    Reader(){require(power==1&&activeBand<5,"NFC without CC power");}
    Tap poll()override{
        if(failScan.exchange(false))throw std::runtime_error("No reader");
        if(++scans==1)return {"04050607","d00000"};
        return {};
    }
};
struct Link final:Radio {
    std::vector<uint8_t> echo;
    Link(int band){require((power==1)==(band<5),"wrong rail");require(!activeBand,"two radios");activeBand=band;++opens;}
    ~Link()override{activeBand=0;}
    void send(const std::vector<uint8_t>& b)override{
        require(b.size()==38,"frame length");
        if(failTx.exchange(false))throw std::runtime_error("SPI failed");
        traffic.push_back(toHex(b));echo=b;++sent;
    }
    std::vector<uint8_t> receive()override{
        if(echo.empty()){std::this_thread::sleep_for(2ms);return {};}
        auto b=echo;echo.clear();return b;
    }
};
std::deque<HardwareEvent> received;
HardwareEvent waitFor(Hardware& hw,const std::string& prefix){
    for(int i=0;i<800;i++){
        auto queue=hw.poll();
        received.insert(received.end(),queue.begin(),queue.end());
        for(auto m=received.begin();m!=received.end();++m)if(m->type==prefix){
            auto event=*m;received.erase(m);return event;
        }
        std::this_thread::sleep_for(3ms);
    }
    throw std::runtime_error("timeout waiting for "+prefix);
}
void expect(Hardware& hw,const std::string& type,const std::string& value){
    auto event=waitFor(hw,type);
    require(event.value==value,type+": expected "+value+", got "+event.value);
}
}
std::unique_ptr<CapPower> openCap(const std::atomic_bool& stop){
    if(badPower.exchange(false))throw std::runtime_error("Missing power");
    if(hangStartup) {
        while(!stop)std::this_thread::sleep_for(3ms);
        throw std::runtime_error("Interrupted");
    }
    return std::make_unique<Power>();
}
std::unique_ptr<Scanner> openScanner(const std::atomic_bool&){return std::make_unique<Reader>();}
std::unique_ptr<Radio> openCc(int b,const std::atomic_bool&){return std::make_unique<Link>(b);}
std::unique_ptr<Radio> openLoRa(int b,const std::atomic_bool&){return std::make_unique<Link>(b);}
int main()try{
    {
        Hardware hw(false);
        hw.send(frame);
        require(!sent&&!activeBand&&!power,"default must be off");
        bool rejected=false;
        try{hw.configure(5,true);}catch(const std::invalid_argument&){rejected=true;}
        require(rejected,"SX1262 and ST25 cannot be used together");
        badPower=true;hw.configure(1,true);
        expect(hw,"radio","Missing power");expect(hw,"nfc","Missing power");
        hw.configure(1,false);expect(hw,"radio","ok");
        hw.configure(1,true);expect(hw,"nfc","ok");
        require(waitFor(hw,"tag").extra=="d00000","NFC data");
        require(opens==1,"reader must not restart radio");
        hw.send("aa");hw.send(std::string(76,'0'));hw.send(frame);expect(hw,"packet",frame);
        failScan=true;expect(hw,"nfc","No reader");
        require(activeBand==1&&power==1,"reader error affected radio");
        hw.configure(1,true);expect(hw,"nfc","ok");
        hw.configure(1,false);
        failTx=true;hw.send(frame);expect(hw,"radio","SPI failed");
        hw.configure(1,false);expect(hw,"radio","ok");
        hw.send(frame);expect(hw,"packet",frame);
        hw.configure(0,false);hw.configure(1,false);expect(hw,"radio","ok");
        hw.send(leave);hw.configure(0,false);
        require(sent==3&&traffic.back()==leave,"last packet lost at power down");
        hw.configure(5,false);expect(hw,"radio","ok");
        require(activeBand==5&&!power,"LoRa did not release CC");
        hw.send(frame);expect(hw,"packet",frame);
        hw.configure(0,true);expect(hw,"nfc","ok");
        require(!activeBand&&power==1,"NFC-only mode");
        hw.configure(0,false);
    }
    require(!activeBand&&!power,"destructor did not release hardware");
    const auto start=std::chrono::steady_clock::now();
    {
        Hardware hw(false);hangStartup=true;hw.configure(1,true);std::this_thread::sleep_for(20ms);
    }
    require(std::chrono::steady_clock::now()-start<500ms,"slow cancellation");
    std::cout<<"Serialized Cap worker, independent failures, retry, close and cancellation passed\n";
    return 0;
}catch(const std::exception& e){std::cerr<<e.what()<<"\n";return 1;}
