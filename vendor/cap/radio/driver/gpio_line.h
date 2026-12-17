#pragma once
// Native GPIO v2 character-device binding for the subset used by this Cap.
#include <string>
#include <utility>
class GpioLine {
public:
    enum class Direction { In, Out };
    explicit GpioLine(int gpio=-1) : gpio_(gpio) {}
    GpioLine(std::string path,int gpio) : gpio_(gpio), path_(std::move(path)) {}
    ~GpioLine(){ unexportLine(); }
    GpioLine(const GpioLine&)=delete;
    GpioLine& operator=(const GpioLine&)=delete;
    bool valid() const { return gpio_>=0; }
    void exportLine() {} // acquisition happens with the initial level or edge
    void unexportLine();
    void setDirection(Direction);
    void setValue(bool);
    bool getValue() const;
    void setEdge(const std::string&);
    bool waitForEdge(int timeoutMs) const;
private:
    void request(bool output,bool high,bool rising);
    int gpio_, fd_=-1;
    bool output_=false;
    std::string path_="/dev/gpiochip0";
};
