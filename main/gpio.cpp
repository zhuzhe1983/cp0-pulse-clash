#include "radio/driver/gpio_line.h"
#include <cerrno>
#include <cstdio>
#include <fcntl.h>
#include <linux/gpio.h>
#include <poll.h>
#include <stdexcept>
#include <system_error>
#include <sys/ioctl.h>
#include <unistd.h>
namespace {
[[noreturn]] void failed(int gpio, const char* op) {
    const int e=errno;
    throw std::system_error(e,std::generic_category(),"GPIO"+std::to_string(gpio)+" "+op);
}
}
void GpioLine::unexportLine() {
    if(fd_>=0)close(fd_);
    fd_=-1;
}
void GpioLine::request(bool output,bool high,bool rising) {
    if (!valid()) return; // the CC1101 CS line is owned by the SPI kernel driver
    unexportLine();
    const int chip=open(path_.c_str(),O_RDONLY|O_CLOEXEC);
    if(chip<0)failed(gpio_,"open");
    gpio_v2_line_request req{};
    req.num_lines=1;req.offsets[0]=gpio_;
    std::snprintf(req.consumer,sizeof(req.consumer),"pulse-clash");
    req.config.flags=output?GPIO_V2_LINE_FLAG_OUTPUT:GPIO_V2_LINE_FLAG_INPUT;
    if(rising) req.config.flags|=GPIO_V2_LINE_FLAG_EDGE_RISING;
    if(output) {
        req.config.num_attrs=1;
        req.config.attrs[0].mask=1;
        req.config.attrs[0].attr.id=GPIO_V2_LINE_ATTR_ID_OUTPUT_VALUES;
        req.config.attrs[0].attr.values=high;
    }
    const int rc=ioctl(chip,GPIO_V2_GET_LINE_IOCTL,&req),saved=errno;
    close(chip);
    if(rc<0){errno=saved;failed(gpio_,"request");}
    fd_=req.fd;output_=output;
}
void GpioLine::setDirection(Direction d) { request(d==Direction::Out,false,false); }
void GpioLine::setValue(bool v) {
    if(!valid())return;
    if(fd_<0||!output_){request(true,v,false);return;}
    gpio_v2_line_values values{};values.bits=v;values.mask=1;
    if(ioctl(fd_,GPIO_V2_LINE_SET_VALUES_IOCTL,&values)<0)failed(gpio_,"write");
}
bool GpioLine::getValue() const {
    gpio_v2_line_values values{};values.mask=1;
    if(ioctl(fd_,GPIO_V2_LINE_GET_VALUES_IOCTL,&values)<0)failed(gpio_,"read");
    return values.bits&1;
}
void GpioLine::setEdge(const std::string& edge) {
    if(edge!="rising")throw std::invalid_argument("Unsupported GPIO edge");
    request(false,false,true);
}
bool GpioLine::waitForEdge(int ms) const {
    pollfd p{fd_,POLLIN,0};
    const int n=poll(&p,1,ms);
    if(!n || (n<0&&errno==EINTR))return false;
    if(n<0 || !(p.revents&POLLIN))failed(gpio_,"poll");
    gpio_v2_line_event ev{};
    if(read(fd_,&ev,sizeof(ev))!=sizeof(ev))failed(gpio_,"edge");
    return ev.id==GPIO_V2_LINE_EVENT_RISING_EDGE;
}
