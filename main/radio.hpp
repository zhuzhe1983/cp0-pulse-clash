#pragma once
#include <atomic>
#include <memory>
#include <string>
#include <vector>
#include <cstdint>
struct Radio {
    virtual ~Radio()=default;
    virtual void send(const std::vector<uint8_t>&)=0;
    virtual std::vector<uint8_t> receive()=0;
};
struct Tap { std::string uid, ndef; };
struct Scanner {
    virtual ~Scanner()=default;
    virtual Tap poll()=0;
};
struct CapPower { virtual ~CapPower()=default; };
std::unique_ptr<CapPower> openCap(const std::atomic_bool& stop);
std::unique_ptr<Radio> openCc(int preset,const std::atomic_bool& stop);
std::unique_ptr<Scanner> openScanner(const std::atomic_bool& stop);
std::unique_ptr<Radio> openLoRa(int preset,const std::atomic_bool& stop);
std::string toHex(const std::vector<uint8_t>&);
