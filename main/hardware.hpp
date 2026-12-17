#pragma once
#include <atomic>
#include <condition_variable>
#include <deque>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

struct HardwareEvent { std::string type, value, extra; };
class Hardware {
public:
    explicit Hardware(bool simulate);
    ~Hardware();
    void configure(int preset,bool nfc);
    void send(const std::string& hex);
    std::deque<HardwareEvent> poll();
    Hardware(const Hardware&)=delete;
    Hardware& operator=(const Hardware&)=delete;
private:
    void worker();
    void push(HardwareEvent event);
    bool simulated;
    std::mutex lock;
    std::condition_variable change;
    int desired=0;
    bool tap=false;
    bool closing=false;
    unsigned generation=0;
    std::atomic_bool cancel{false}, quit{false};
    std::deque<HardwareEvent> events;
    std::deque<std::string> outbox;
    std::thread background;
};
