// In-memory CC1101 register and FIFO model. No Linux spidev access.
#include "radio/driver/cc1101.h"
#include "radio/driver/cc1101_registers.hpp"
#include <array>
#include <cmath>
#include <deque>
#include <iostream>
#include <stdexcept>
namespace {
std::array<uint8_t,64> regs;
std::deque<uint8_t> incoming,tx;
std::vector<uint8_t> packet;
bool sw=false,stuck=false;
uint8_t version=0x14;
void check(bool pass,const char* msg){if(!pass)throw std::runtime_error(msg);}
void inject(bool good){
    incoming.assign(packet.begin(),packet.end());
    incoming.push_back(0x91);
    incoming.push_back(good?0xab:0x2b);
}
}
void GpioLine::setDirection(Direction) {}
void GpioLine::unexportLine() {}
void GpioLine::setEdge(const std::string&) {}
void GpioLine::setValue(bool x){if(gpio_==14)sw=x;}
SpiDevice::~SpiDevice()=default;
uint8_t SpiDevice::transfer(uint8_t cmd){
    switch(cmd){
        case 0x30:regs.fill(0);regs[0x31]=version;regs[0x35]=1;break;
        case 0x31:regs[0x35]=0x12;break;
        case 0x34:regs[0x35]=0x0d;break;
        case 0x35:packet.assign(tx.begin(),tx.end());regs[0x35]=1;break;
        case 0x36:regs[0x35]=1;break;
        case 0x39:regs[0x35]=0;break;
        case 0x3a:incoming.clear();break;
        case 0x3b:tx.clear();break;
        default:throw std::runtime_error("unknown command");
    }
    return 0;
}
void SpiDevice::transfer(const uint8_t* in,uint8_t* out,size_t n){
    check(n==2&&(*in&0x80),"invalid register read");
    auto r=*in&63;
    if(r==0x3f){
        check(!incoming.empty(),"read past FIFO");
        out[1]=incoming.front();incoming.pop_front();
    }else if(r==0x3b)out[1]=stuck?0xff:uint8_t(incoming.size());
    else out[1]=regs[r];
}
void SpiDevice::writeBytes(const uint8_t* in,size_t n){
    unsigned r=*in&63;
    check(n>=2&&!(*in&0x80),"invalid register write");
    if(r==0x3f)tx.insert(tx.end(),in+1,in+n);
    else {check(n==2,"unexpected write");regs[r]=in[1];}
}
int main()try{
    SpiDevice spi;CC1101Radio radio(spi,{-1,15,14,-1});
    std::vector<uint8_t> msg(38);
    for(size_t i=0;i<msg.size();i++)msg[i]=uint8_t(i+13);
    for(float f:{433.920f,868.0f,315.0f,915.0f}){
        RadioConfig profile;profile.freq_mhz=f;profile.power_dbm=-10;
        version=(f==868.0f?0x94:0x14);
        radio.begin(profile);radio.startReceive();
        float actual=((regs[13]<<16)|(regs[14]<<8)|regs[15])*26.0f/65536;
        check(std::abs(actual-f)<.001,"frequency");
        check(regs[4]==0x12&&regs[5]==0xad,"sync word");
        check((regs[7]&4)&&(regs[8]&7)==5,"CRC and variable framing");
        check((regs[0x17]&0x0f)==0x0c,"stay in RX");
        const auto antenna=cc1101_driver::antennaSelection(f);
        check(sw==antenna.sw0&&regs[0]==antenna.iocfg2,"antenna route");
        check(regs[62]==*cc1101_driver::paTableValue(f,-10),"PA profile");
        radio.transmit(msg.data(),msg.size());radio.startReceive();
        check(packet.size()==39&&packet[0]==38,"TX FIFO");
        RxPacket rx;
        inject(true);
        check(radio.receive(rx,12)&&rx.data==msg&&rx.crc_ok,"RX FIFO");
        inject(false);
        check(radio.receive(rx,12)&&!rx.crc_ok,"CRC status");
        check(!radio.receive(rx,4),"empty FIFO");
        if(f==868.0f){
            stuck=true;bool released=false;
            try{radio.receive(rx,4);}catch(const std::runtime_error&){released=true;}
            check(released,"stuck MISO");stuck=false;
        }
        radio.sleep();radio.releaseHostControlLines();
    }
    std::atomic_bool stop{true};
    try {radio.begin(RadioConfig{},&stop);check(false,"cancellation");}catch(const CC1101Cancelled&){}
    std::cout<<"Four CC1101 profiles, TX/RX, CRC, no packet and cancellation passed\n";
    return 0;
}catch(const std::exception& e){std::cerr<<e.what()<<"\n";return 1;}
