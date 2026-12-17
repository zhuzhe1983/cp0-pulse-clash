#include "input.hpp"
#include <cstdlib>
#include <iostream>
#include <stdexcept>
#ifdef PULSE_DEVICE
#include <linux/input.h>
#include <fcntl.h>
#include <unistd.h>
#elif !defined(PULSE_HEADLESS_ONLY)
#define SDL_MAIN_HANDLED
#include <SDL.h>
#endif
namespace {
#ifdef PULSE_DEVICE
std::string keyName(int code) {
    if(code>=KEY_1&&code<=KEY_9)return std::string(1,char('1'+code-KEY_1));
    if(code==KEY_0)return "0";
    switch(code){
        case KEY_ESC:return "esc"; case KEY_BACKSPACE:case KEY_DELETE:return "back";
        case KEY_ENTER:case KEY_KPENTER:return "ok";case KEY_SPACE:return "space";
        case KEY_TAB:return "tab";case KEY_UP:case KEY_F:return "up";
        case KEY_LEFT:case KEY_Z:return "left";case KEY_DOWN:case KEY_X:return "down";
        case KEY_RIGHT:case KEY_C:return "right";case KEY_N:return "n";
        case KEY_H:return "h";case KEY_L:return "l";case KEY_R:return "r";
        case KEY_D:return "d";case KEY_A:return "a";case KEY_P:return "p";case KEY_T:return "t";
        case KEY_M:return "m";case KEY_I:return "i";case KEY_B:return "b";
        default:return {};
    }
}
#elif !defined(PULSE_HEADLESS_ONLY)
std::string keyName(SDL_Keycode key){
    switch(key){
        case SDLK_ESCAPE:return "esc";case SDLK_BACKSPACE:case SDLK_DELETE:return "back";
        case SDLK_RETURN:case SDLK_KP_ENTER:return "ok";case SDLK_SPACE:return "space";
        case SDLK_TAB:return "tab";case SDLK_UP:case SDLK_f:return "up";
        case SDLK_DOWN:case SDLK_x:return "down";case SDLK_LEFT:case SDLK_z:return "left";
        case SDLK_RIGHT:case SDLK_c:return "right";
        default:if((key>='0'&&key<='9')||(key>='a'&&key<='z'))return std::string(1,char(key));return {};
    }
}
#endif
}
Input::Input(){
#ifdef PULSE_DEVICE
    const char* path=std::getenv("PULSE_KEYBOARD");
    if(!path||!*path)path="/dev/input/by-path/platform-3f804000.i2c-event";
    fd=open(path,O_RDONLY|O_NONBLOCK|O_CLOEXEC);
    if(fd<0)throw std::runtime_error(std::string("Cannot open keyboard ")+path);
    std::cerr<<"PULSE evdev "<<path<<"\n";
#endif
}
Input::~Input(){
#ifdef PULSE_DEVICE
    if(fd>=0)close(fd);
#endif
}
void Input::event(const std::string& key,int value,int64_t now,std::vector<std::string>& out){
    if(key.empty())return;
    if(key=="esc"||key=="back"){
        if(value==1&&escapeSince<0){escapeSince=now;backLong=false;}
        if(value==0&&escapeSince>=0){
            if(!backLong)out.push_back(now-escapeSince>=850?"quit":key);
            escapeSince=-1;
        }
    }else if(value==1||(value==2&&(key=="left"||key=="right"||key=="up"||key=="down")))out.push_back(key);
}
std::vector<std::string> Input::poll(int64_t now){
    std::vector<std::string> out;
#ifdef PULSE_DEVICE
    input_event ev{};
    while(read(fd,&ev,sizeof(ev))==sizeof(ev)){
        if(ev.type==EV_KEY)event(keyName(ev.code),ev.value,now,out);
    }
#elif !defined(PULSE_HEADLESS_ONLY)
    SDL_Event e;
    while(SDL_PollEvent(&e)){
        if(e.type==SDL_QUIT)out.emplace_back("quit");
        if(e.type==SDL_KEYDOWN||e.type==SDL_KEYUP)event(keyName(e.key.keysym.sym),e.type==SDL_KEYUP?0:e.key.repeat?2:1,now,out);
    }
#endif
    if(!backLong&&escapeSince>=0&&now-escapeSince>=850){backLong=true;out.emplace_back("quit");}
    return out;
}
