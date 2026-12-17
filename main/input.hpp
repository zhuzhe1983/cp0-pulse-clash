#pragma once
#include <cstdint>
#include <string>
#include <vector>
class Input {
#ifdef PULSE_DEVICE
    int fd=-1;
#endif
    int64_t escapeSince=-1;
    bool backLong=false;
    void event(const std::string&,int,int64_t,std::vector<std::string>&);
public:
    Input();
    ~Input();
    std::vector<std::string> poll(int64_t now);
};
