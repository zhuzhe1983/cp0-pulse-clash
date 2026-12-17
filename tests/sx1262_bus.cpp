// Exercise the unchanged RadioLib SX1262 classes, including the HAL I/O
// contract, with a deterministic SPI/register model. This never opens a bus.
#include "sx1262.hpp"
#include "modules/SX126x/SX1262.h"
#include <algorithm>
#include <array>
#include <cmath>
#include <cstring>
#include <iostream>
#include <stdexcept>
#include <string>
namespace {
void check(bool ok,const char* what){if(!ok)throw std::runtime_error(what);}
struct Fake final:RadioLibHal{
    std::array<uint8_t,65536> reg{};
    std::vector<uint8_t> data;
    uint16_t irq=0;
    uint8_t modem=0,sf=0,bw=0,cr=0;
    uint32_t hz=0;
    bool txSuccess=true,rx=false,sleeping=false;
    size_t sends=0;
    uint64_t now=0;
    explicit Fake(bool attached=true):RadioLibHal(0,1,0,1,1,2){
        if(attached)std::memcpy(&reg[0x320],RADIOLIB_SX1262_CHIP_TYPE,6);
    }
    void pinMode(uint32_t pin,uint32_t)override{check(pin==22||pin==23||pin==26||pin==RADIOLIB_NC,"pin");}
    void digitalWrite(uint32_t pin,uint32_t)override{check(pin==26||pin==RADIOLIB_NC,"reset pin");}
    uint32_t digitalRead(uint32_t pin)override{return pin==23&&irq?1:0;}
    void attachInterrupt(uint32_t,void(*)(),uint32_t)override{}
    void detachInterrupt(uint32_t)override{}
    void delay(RadioLibTime_t n)override{now+=1000*n;}
    void delayMicroseconds(RadioLibTime_t n)override{now+=n;}
    RadioLibTime_t millis()override{return now/1000;}
    RadioLibTime_t micros()override{return now;}
    long pulseIn(uint32_t,uint32_t,RadioLibTime_t)override{return 0;}
    void yield()override{now+=500;check(now<30000000,"unbounded radio loop");}
    void spiBegin()override{}
    void spiBeginTransaction()override{}
    void spiEndTransaction()override{}
    void spiEnd()override{}
    void spiTransfer(uint8_t* a,size_t n,uint8_t* r)override{
        check(a&&r&&n>0,"SPI argument");
        now+=4*n;
        std::memset(r,0,n);
        if(n>1)r[1]=0x22; // standby, valid command
        const unsigned addr=n>=3?unsigned(a[1])*256+a[2]:0;
        switch(a[0]){
            case 0x1d:check(n>=4&&addr+n-4<=reg.size(),"register read");
                std::copy_n(reg.data()+addr,n-4,r+4);break;
            case 0x0d:check(n>=3&&addr+n-3<=reg.size(),"register write");
                std::copy_n(a+3,n-3,reg.data()+addr);break;
            case 0x8a:modem=a[1];break;
            case 0x11:r[2]=modem;break;
            case 0xc0:if(n>2)r[2]=0x22;break;
            case 0x8b:sf=a[1];bw=a[2];cr=a[3];break;
            case 0x86:hz=uint32_t(((uint32_t(a[1])<<24)|(a[2]<<16)|(a[3]<<8)|a[4])*32000000.0/33554432.0);break;
            case 0x12:r[2]=irq>>8;r[3]=irq&255;break;
            case 0x02:irq&=~addr;break;
            case 0x13:r[2]=uint8_t(data.size());r[3]=0;break;
            case 0x0e:check(a[1]==0,"TX offset");data.assign(a+2,a+n);break;
            case 0x1e:check(n>=3&&n-3<=data.size()&&a[1]==0,"FIFO read");std::copy_n(data.data(),n-3,r+3);break;
            case 0x82:rx=true;break;
            case 0x83:rx=false;sends++;irq=txSuccess?1:0;break;
            case 0x80:rx=false;break;
            case 0x84:sleeping=true;break;
        }
    }
    void deliver(const std::vector<uint8_t>& bytes,bool good){
        check(rx,"radio not in receive mode");data=bytes;irq=good?2:0x42;
    }
};
}
int main()try{
    for(int b:{5,6}){
        Fake hal;
        auto radio=openGameModem(b,hal);
        check(hal.modem==1&&hal.sf==7&&hal.bw==4&&hal.cr==1,"LoRa SF7/125 kHz/4-5");
        check(std::abs(double(hal.hz)-(b==5?869525000:915000000))<200,"frequency");
        check(hal.reg[0x740]==0x14&&hal.reg[0x741]==0x24,"sync");
        check(hal.sends==0&&radio->receive().empty(),"silent listener");
        std::vector<uint8_t> data(38,0x53);
        data[0]=0x50;data[1]=0x4c;
        radio->send(data);
        check(hal.sends==1&&hal.data==data&&hal.rx,"transmit then rearm RX");
        hal.deliver(data,true);check(radio->receive()==data,"receive");
        hal.deliver(data,false);check(radio->receive().empty(),"CRC failure");
        hal.deliver({1,2,3},true);check(radio->receive().empty(),"short payload");
        hal.txSuccess=false;
        bool timeout=false;
        try{radio->send(data);}catch(const std::runtime_error&){timeout=true;}
        check(timeout,"missing TX_DONE should time out");
        radio.reset();check(hal.sleeping,"no sleep command");
    }
    Fake missing(false);
    bool failed=false;
    try{auto none=openGameModem(5,missing);}catch(const std::runtime_error&){failed=true;}
    check(failed&&missing.sends==0,"missing chip");
    std::cout<<"SX1262 probe, LoRa profiles, TX/RX, CRC, timeout and sleep passed\n";
    return 0;
}catch(const std::exception& e){std::cerr<<e.what()<<"\n";return 1;}
