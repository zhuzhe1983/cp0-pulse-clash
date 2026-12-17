#include "display.hpp"
#include "hardware.hpp"
#include "input.hpp"
#include "runtime.hpp"
#include <algorithm>
#include <chrono>
#include <csignal>
#include <cstdlib>
#include <filesystem>
#include <iostream>
#include <memory>
#include <random>
#include <sstream>
#include <stdexcept>
#include <string>
#include <thread>

namespace {
using Clock=std::chrono::steady_clock;
volatile std::sig_atomic_t stopping=0;
void stop(int){stopping=1;}
std::string env(const char* name,const std::string& fallback=""){
    auto p=std::getenv(name);return p&&*p?p:fallback;
}
std::string directory(const char* exe){
    namespace fs=std::filesystem;
    if(auto path=env("PULSE_ROOT");!path.empty())return path;
    auto here=fs::weakly_canonical(fs::absolute(exe)).parent_path();
    for(auto root:{here.parent_path()/"share"/"pulse-clash",here.parent_path(),here.parent_path().parent_path(),fs::current_path()})
        if(fs::is_regular_file(root/"game"/"app.js"))return root.string();
    throw std::runtime_error("PULSE data directory not found");
}
std::string settings(bool test){
    std::string base=env("PULSE_SAVE_DIR");
    if(base.empty()&&test)return {};
    if(base.empty()){
        base=env("XDG_STATE_HOME");
        if(base.empty()){
            auto home=env("HOME");if(home.empty())return {};
            base=home+"/.local/state";
        }
        base+="/pulse-clash";
    }
    return base+"/state.json";
}
}
int main(int argc,char** argv)try {
    std::signal(SIGINT,stop);std::signal(SIGTERM,stop);std::signal(SIGHUP,stop);
    bool headless=false,bridge=false,output=false,simulate=false;
    std::string keys,shot,icon,seed,lang=env("PULSE_LANG",env("LC_ALL",env("LC_MESSAGES",env("LANG","zh"))));
    for(int i=1;i<argc;i++){
        const std::string a=argv[i];
        auto arg=[&](){if(++i>=argc)throw std::invalid_argument(a+" needs a value");return std::string(argv[i]);};
        if(a=="--headless")headless=true;
        else if(a=="--bridge"){bridge=true;headless=true;simulate=true;}
        else if(a=="--state")output=true;
        else if(a=="--lang")lang=arg();
        else if(a=="--seed")seed=arg();
        else if(a=="--keys")keys=arg();
        else if(a=="--capture")shot=arg();
        else if(a=="--icon"){icon=arg();headless=true;}
        else throw std::invalid_argument("Unknown option "+a);
    }
    if(seed.empty())seed=std::to_string(std::random_device{}());
    const auto root=directory(argv[0]);
    Painter paint(root);
    const bool scripted=headless||output||!keys.empty()||!shot.empty();
    // Scripted commands can never open SPI or transmit over the air.
    Hardware hw(simulate||headless||scripted);
    Runtime js(root,paint,hw,settings(scripted));
    js.call("init",{lang,seed,js.saved(),(simulate||scripted)?"sim":"normal"});
    if(!icon.empty()){
        paint.size(256,256);js.call("icon");writePng(icon,paint.pixels,256,256);return 0;
    }
    Display display(paint,headless);
    auto draw=[&](){js.call("draw");display.render();};
    auto state=[&](){std::cout<<js.call("state")<<std::endl;};
    int64_t now=0;
    auto tick=[&](int64_t t){now=t;return js.call("tick",{std::to_string(now)})=="true";};
    auto process=[&](){
        bool changed=false;
        for(const auto& e:hw.poll()){
            if(e.type=="tx"){if(bridge)std::cout<<"TX "<<e.value<<"\n";continue;}
            js.call("event",{e.type,e.value,e.extra});changed=true;
        }
        return changed;
    };
    auto step=[&](const std::string& input){
        auto split=input.find(' ');
        const auto cmd=input.substr(0,split),v=split==input.npos?"":input.substr(split+1);
        if(cmd=="wait") {
            const int64_t until=now+std::clamp(std::stoll(v),0LL,120000LL);
            while(now<until){tick(std::min(until,now+50));process();}
        } else if(cmd=="packet"&&bridge)js.call("event",{"packet",v,""});
        else if(cmd=="tag"&&scripted){
            auto i=v.find(' ');if(i==v.npos)throw std::invalid_argument("tag needs UID and NDEF");
            js.call("event",{"tag",v.substr(0,i),v.substr(i+1)});
        } else if(cmd=="shot"&&bridge){draw();writePng(v,display.pixels());}
        else if(cmd=="quit")js.quitting=true;
        else if(cmd!="state"&&cmd!="")js.call("key",{cmd=="key"?v:cmd});
        process();tick(now);process();
    };
    tick(0);draw();
    if(scripted){
        std::istringstream steps(keys);
        for(std::string key;std::getline(steps,key,',');)step(key);
        draw();
        if(!shot.empty())writePng(shot,display.pixels());
        if(output||bridge)state();
        if(bridge)for(std::string line;!js.quitting&&std::getline(std::cin,line);){
            step(line);draw();state();
        }
        return paint.missing()?2:0;
    }
    Input input;
    const auto start=Clock::now();
    while(!stopping&&!js.quitting){
        bool changed=tick(std::chrono::duration_cast<std::chrono::milliseconds>(Clock::now()-start).count());
        changed=process()||changed;
        for(auto& key:input.poll(now)){
            if(key=="quit"){js.quitting=true;break;}
            js.call("key",{key});changed=true;
        }
        if(changed)draw();
        std::this_thread::sleep_for(std::chrono::milliseconds(14));
    }
    js.call("shutdown");
    return 0;
}catch(const std::exception& e){
    std::cerr<<"PULSE: "<<e.what()<<"\n";return 1;
}
