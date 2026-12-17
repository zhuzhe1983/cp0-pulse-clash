#include "sx1262.hpp"
#include "modules/SX126x/SX1262.h"
#include <algorithm>
#include <stdexcept>
#include <thread>
#include <chrono>
using namespace std::chrono_literals;

namespace {
void check(int status) {
    if(status!=RADIOLIB_ERR_NONE)throw std::runtime_error("SX1262 error "+std::to_string(status));
}
struct GameModem final:Radio {
    Module mod;
    SX1262 radio;
    GameModem(int band,RadioLibHal& hal):mod(&hal,RADIOLIB_NC,23,26,22),radio(&mod) {
        if(band!=5 && band!=6)throw std::invalid_argument("Select LoRa band");
        mod.spiConfig.timeout=100;
        // Private point-to-point datagrams, not the public LoRaWAN sync word.
        check(radio.begin(band==5?869.525f:915.0f,125.0f,7,5,0x12,0,12,3.0f,false));
        check(radio.setCurrentLimit(140.0f));
        check(radio.setDio2AsRfSwitch(true));
        check(radio.setCRC(2));
        check(radio.startReceive());
    }
    ~GameModem() override {try{radio.sleep();}catch(...){}}
    void send(const std::vector<uint8_t>& b) override {
        if(b.size()!=38)throw std::logic_error("LoRa frame size");
        check(radio.transmit(b.data(),b.size()));
        check(radio.startReceive());
    }
    std::vector<uint8_t> receive() override {
        if(!(radio.getIrqFlags()&RADIOLIB_SX126X_IRQ_RX_DONE)){
            std::this_thread::sleep_for(9ms);return {};
        }
        uint8_t buf[256]{};
        const size_t length=radio.getPacketLength();
        const int status=radio.readData(buf,std::min(length,size_t(255)));
        check(radio.startReceive());
        if(length!=38 || status!=RADIOLIB_ERR_NONE)return {};
        return {buf,buf+length};
    }
};
}
std::unique_ptr<Radio> openGameModem(int band,RadioLibHal& hal){
    return std::make_unique<GameModem>(band,hal);
}
