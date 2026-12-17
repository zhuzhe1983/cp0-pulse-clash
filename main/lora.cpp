// SX1262 is a different physical Cap. It owns GPIO22 as BUSY and GPIO26
// as RESET; never use its HAL while the CC1101/ST25R3916 session is open.
#include "radio.hpp"
#include "radio/driver/gpio_line.h"
#include "radio/driver/spi_device.h"
#include "sx1262.hpp"
#include "Hal.h"
#include <array>
#include <chrono>
#include <fcntl.h>
#include <fstream>
#include <linux/i2c.h>
#include <linux/i2c-dev.h>
#include <stdexcept>
#include <sys/ioctl.h>
#include <thread>
#include <unistd.h>
using namespace std::chrono_literals;

namespace {
class Antenna {
    int fd=-1;
    const std::array<uint8_t,3> regs{5,3,7};
    std::array<uint8_t,3> before{};
    size_t touched=0;
    uint8_t get(uint8_t addr) {
        uint8_t val=0;
        i2c_msg msgs[]={{0x43,0,1,&addr},{0x43,I2C_M_RD,1,&val}};
        i2c_rdwr_ioctl_data request{msgs,2};
        if(ioctl(fd,I2C_RDWR,&request)!=2)throw std::runtime_error("LoRa Cap: no PI4IO at I2C 0x43");
        return val;
    }
    void set(uint8_t reg,uint8_t value) {
        const uint8_t current=get(reg);
        uint8_t bytes[]={reg,static_cast<uint8_t>((current&0xfe)|(value&1))};
        if(bytes[1]==current)return;
        i2c_msg msg{0x43,0,2,bytes};
        i2c_rdwr_ioctl_data request{&msg,1};
        if(ioctl(fd,I2C_RDWR,&request)!=1)throw std::runtime_error("LoRa PI4IO antenna control");
    }
public:
    void enable() {
        int usb=0;
        std::ifstream("/sys/class/leds/ext_usb_gpio_fun/brightness")>>usb;
        if(usb)throw std::runtime_error("EXT P0/P1 in USB mode. Select GPIO.");
        const char* led="/sys/class/leds/ext_5v_out/brightness";
        int on=0;
        if(!(std::ifstream(led)>>on))throw std::runtime_error("EXT 5V unavailable");
        if(!on) {
            if(!(std::ofstream(led)<<"1\n"<<std::flush))throw std::runtime_error("Enable EXT 5V in Settings");
            std::this_thread::sleep_for(180ms);
        }
        fd=open("/dev/i2c-1",O_RDWR|O_CLOEXEC);
        if(fd<0)throw std::runtime_error("Cannot open /dev/i2c-1");
        // Match the Cap-LoRa-1262 P0 enable sequence. Preserve the other pins.
        (void)get(1);
        for(size_t i=0;i<regs.size();i++)before[i]=get(regs[i]);
        for(size_t i=0;i<regs.size();i++){touched=i+1;set(regs[i],i<2);}
    }
    ~Antenna() {
        while(touched>0){--touched;try{set(regs[touched],before[touched]);}catch(...){}}
        if(fd>=0)close(fd);
    }
};
struct Hal final: RadioLibHal {
    SpiDevice spi;
    std::chrono::steady_clock::time_point busySince{};
    GpioLine irq{23},busy{22},reset{26};
    const std::atomic_bool& stop;
    explicit Hal(const std::atomic_bool& cancelled):RadioLibHal(0,1,0,1,1,2),stop(cancelled){}
    void pinMode(uint32_t pin,uint32_t) override {
        if(pin==26)reset.setValue(true);
        if(pin==22)busy.setDirection(GpioLine::Direction::In);
        if(pin==23)irq.setDirection(GpioLine::Direction::In);
    }
    void digitalWrite(uint32_t pin,uint32_t value) override {if(pin==26)reset.setValue(value!=0);}
    uint32_t digitalRead(uint32_t pin) override {
        if(stop)return 0;
        if(pin!=22)return pin==23?irq.getValue():0;
        const bool high=busy.getValue();
        if(!high)busySince={};
        else if(busySince==decltype(busySince){})busySince=std::chrono::steady_clock::now();
        else if(std::chrono::steady_clock::now()-busySince>500ms)throw std::runtime_error("SX1262 BUSY timeout");
        return high;
    }
    void yield() override {
        if(stop)throw std::runtime_error("LoRa cancelled");
        std::this_thread::sleep_for(350us);
    }
    void attachInterrupt(uint32_t,void(*)(),uint32_t) override {}
    void detachInterrupt(uint32_t) override {}
    void delay(RadioLibTime_t ms) override {
        if(stop)throw std::runtime_error("LoRa cancelled");
        std::this_thread::sleep_for(std::chrono::milliseconds(ms));
    }
    void delayMicroseconds(RadioLibTime_t us) override {
        std::this_thread::sleep_for(std::chrono::microseconds(us));
    }
    RadioLibTime_t millis() override {return std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now().time_since_epoch()).count();}
    RadioLibTime_t micros() override {return std::chrono::duration_cast<std::chrono::microseconds>(std::chrono::steady_clock::now().time_since_epoch()).count();}
    long pulseIn(uint32_t,uint32_t,RadioLibTime_t) override {return 0;}
    void spiBegin() override {}
    void spiBeginTransaction() override {}
    void spiEndTransaction() override {}
    void spiEnd() override {}
    void spiTransfer(uint8_t* tx,size_t len,uint8_t* rx) override {
        if(len>512)throw std::runtime_error("LoRa SPI length");
        uint8_t filler[512]{};
        spi.transfer(tx?tx:filler,rx?rx:filler,len);
    }
};
struct LoRa final:Radio {
    Antenna antenna;
    Hal hal;
    std::unique_ptr<Radio> modem;
    LoRa(int band,const std::atomic_bool& stop):hal(stop) {
        antenna.enable();
        hal.spi.openDevice("/dev/spidev0.1",1000000,0,8,false);
        modem=openGameModem(band,hal);
    }
    void send(const std::vector<uint8_t>& b)override{modem->send(b);}
    std::vector<uint8_t> receive()override{return modem->receive();}
};
}
std::unique_ptr<Radio> openLoRa(int n,const std::atomic_bool& stop){return std::make_unique<LoRa>(n,stop);}
