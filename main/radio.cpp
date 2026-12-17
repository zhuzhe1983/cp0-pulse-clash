#include "radio.hpp"
#include "hal/cardputerzero_cc1101_power.hpp"
#include "hal/cap_spi_overlay.hpp"
#include "nfc/st25r3916_driver.hpp"
#include "radio/driver/cc1101.h"
#include <algorithm>
#include <chrono>
#include <fstream>
#include <stdexcept>
#include <thread>

namespace {
using namespace std::chrono_literals;
using namespace cap_nfc::nfc;
void delayUntil(std::chrono::milliseconds duration,const std::atomic_bool& stop) {
    const auto end=std::chrono::steady_clock::now()+duration;
    while(std::chrono::steady_clock::now()<end) {
        if(stop)throw std::runtime_error("Cap stopped");
        std::this_thread::sleep_for(5ms);
    }
}
struct SharedPower final:CapPower {
    cc1101_chat::CardputerZeroCc1101Power cap;
    explicit SharedPower(const std::atomic_bool& stop) {
        int usb=0;
        std::ifstream("/sys/class/leds/ext_usb_gpio_fun/brightness")>>usb;
        if(usb)throw std::runtime_error("EXT P0/P1 in USB mode. Select GPIO.");
        std::string err;
        if(!cap.enable(err,&stop))throw std::runtime_error("CC1101 power: "+err);
        delayUntil(1500ms,stop);
    }
    ~SharedPower() override {cap.disable(true);} // same SPI bus as the LCD
};
struct SubG final:Radio {
    SpiDevice spi;
    CC1101Radio cc;
    const std::atomic_bool& stop;
    explicit SubG(int preset,const std::atomic_bool& cancelled):cc(spi,BoardPins{-1,15,14,-1}),stop(cancelled) {
        static constexpr float bands[]={433.920f,868.000f,915.000f,315.000f};
        if(preset<1||preset>4)throw std::invalid_argument("Select a CC1101 band");
        spi.openDevice("/dev/spidev0.1",500000,0,8,false);
        RadioConfig cfg;
        cfg.freq_mhz=bands[preset-1]; cfg.power_dbm=-10;
        try {
            cc.begin(cfg,&stop);
            cc.startReceive();
        } catch(...) {cc.releaseHostControlLines();throw;}
    }
    ~SubG() override {
        try {cc.sleep();} catch(...) {}
        cc.releaseHostControlLines();
    }
    void send(const std::vector<uint8_t>& bytes) override {
        if(bytes.size()!=38)throw std::logic_error("Invalid game packet size");
        cc.transmit(bytes.data(),bytes.size(),1000,&stop);
        cc.startReceive();
    }
    std::vector<uint8_t> receive() override {
        RxPacket p;
        if(cc.receive(p,12,&stop) && p.crc_ok && p.data.size()==38)return p.data;
        return {};
    }
};
struct TapReader final:Scanner,St25r3916Transport {
    SpiDevice spi;
    GpioLine irq{23};
    St25r3916Driver reader{*this};
    CancellationToken cancel;
    std::string last;
    int empty=0;
    explicit TapReader(const std::atomic_bool& stop):cancel(stop) {
        std::string why;
        if(!cap_nfc::hal::ensureCapSpiOverlay("/dev/spidev0.2",why,&stop))
            throw std::runtime_error("SPI CS2: "+why);
        irq.setEdge("rising");
        spi.openDevice("/dev/spidev0.2",5000000,1,8,false);
        try { reader.initialize(cancel); reader.startNfcA(cancel); }
        catch(...){ reader.stop();throw; }
    }
    ~TapReader() override { reader.stop(); }
    void transfer(const uint8_t* tx,uint8_t* rx,size_t n) override {spi.transfer(tx,rx,n);}
    bool interruptAsserted() const override {return irq.getValue();}
    bool waitForInterrupt(std::chrono::milliseconds t,const CancellationToken& token) override {
        const auto end=std::chrono::steady_clock::now()+t;
        do {
            token.throwIfCancellationRequested();
            if(irq.waitForEdge(int(std::clamp<int64_t>(t.count(),0,8))))return true;
        }while(std::chrono::steady_clock::now()<end);
        return false;
    }
    void sleepFor(std::chrono::milliseconds t,const CancellationToken& token) override {
        const auto end=std::chrono::steady_clock::now()+t;
        while(std::chrono::steady_clock::now()<end){
            token.throwIfCancellationRequested();
            std::this_thread::sleep_for(std::min(t,2ms));
        }
    }
    Tap poll() override {
        auto r=reader.pollNfcA(cancel);
        if(r.kind==St25r3916NfcAPollKind::NoTag && ++empty>=2)last.clear();
        if(!r.tag)return {};
        empty=0;
        const auto uid=toHex(r.tag->uid);
        if(uid==last)return {}; // require removal even if a tag rests on the reader
        last=uid;
        if(!r.tag->ndefSupported)return {uid,"other"};
        if(!r.tag->ndefReadable)return {uid,"error"};
        return {uid,r.tag->ndefMessage.empty()?"blank":toHex(r.tag->ndefMessage)};
    }
};
}
std::unique_ptr<CapPower> openCap(const std::atomic_bool& stop){return std::make_unique<SharedPower>(stop);}
std::unique_ptr<Radio> openCc(int n,const std::atomic_bool& stop){return std::make_unique<SubG>(n,stop);}
std::unique_ptr<Scanner> openScanner(const std::atomic_bool& stop){return std::make_unique<TapReader>(stop);}
