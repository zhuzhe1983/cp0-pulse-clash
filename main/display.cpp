#include "display.hpp"
#include <lvgl.h>
#include <algorithm>
#include <array>
#include <chrono>
#include <cstring>
#include <cstdlib>
#include <fstream>
#include <iostream>
#include <stdexcept>
#ifdef PULSE_DEVICE
#include <fcntl.h>
#include <linux/fb.h>
#include <sys/ioctl.h>
#include <sys/mman.h>
#include <unistd.h>
#elif !defined(PULSE_HEADLESS_ONLY)
#define SDL_MAIN_HANDLED
#include <SDL.h>
#endif
namespace {
uint32_t ticks(){
    using namespace std::chrono;
    return uint32_t(duration_cast<milliseconds>(steady_clock::now().time_since_epoch()).count());
}
}
struct Display::Impl {
    lv_display_t* display=nullptr;
    lv_obj_t* canvas=nullptr;
    Pixels frame=Pixels(WIDTH*HEIGHT), draw=Pixels(WIDTH*HEIGHT);
#ifdef PULSE_DEVICE
    int fd=-1;
    uint8_t* addr=nullptr;
    fb_var_screeninfo v{};
    fb_fix_screeninfo f{};
    void openPanel(){
        std::vector<std::string> paths;
        if(auto dev=std::getenv("LV_LINUX_FBDEV_DEVICE");dev&&*dev)paths.emplace_back(dev);
        else{
            std::ifstream list("/proc/fb");
            int number=0;std::string name;
            while(list>>number&&std::getline(list,name)){
                auto path="/dev/fb"+std::to_string(number);
                if(name.find("st7789")!=name.npos||name.find("panel-mipi-dbid")!=name.npos)paths.insert(paths.begin(),path);
                else paths.push_back(path);
            }
            paths.emplace_back("/dev/fb_lcd");
        }
        for(const auto& path:paths){
            int handle=open(path.c_str(),O_RDWR|O_CLOEXEC);
            if(handle<0)continue;
            if(ioctl(handle,FBIOGET_VSCREENINFO,&v)||ioctl(handle,FBIOGET_FSCREENINFO,&f)||
                v.xres!=WIDTH||v.yres!=HEIGHT||(v.bits_per_pixel!=16&&v.bits_per_pixel!=32)||
                (size_t(v.xoffset)+WIDTH)*(v.bits_per_pixel/8)>f.line_length||
                (size_t(v.yoffset)+HEIGHT)*f.line_length>f.smem_len) {close(handle);continue;}
            auto page=mmap(nullptr,f.smem_len,PROT_READ|PROT_WRITE,MAP_SHARED,handle,0);
            if(page==MAP_FAILED){close(handle);continue;}
            fd=handle;addr=static_cast<uint8_t*>(page);
            std::cerr<<"PULSE LCD "<<path<<" "<<v.xres<<"x"<<v.yres<<" "<<v.bits_per_pixel<<" bpp\n";
            return;
        }
        throw std::runtime_error("No writable 320x170 panel. Check LV_LINUX_FBDEV_DEVICE.");
    }
    void present(){
        if(!addr)return;
        const bool native=v.bits_per_pixel==16&&v.red.offset==11&&v.green.offset==5&&v.blue.offset==0&&
                          v.red.length==5&&v.green.length==6&&v.blue.length==5;
        auto pack=[](uint32_t n,uint32_t max,fb_bitfield b){
            if(!b.length||b.length>8||b.offset>31)return 0u;
            return ((n*((1u<<b.length)-1)+max/2)/max)<<b.offset;
        };
        for(int y=0;y<HEIGHT;y++){
            const auto src=frame.data()+y*WIDTH;
            auto dst=addr+(v.yoffset+y)*f.line_length+v.xoffset*(v.bits_per_pixel/8);
            if(native){std::memcpy(dst,src,WIDTH*2);continue;}
            for(int x=0;x<WIDTH;x++){
                uint32_t rgb=pack(src[x]>>11,31,v.red)|pack((src[x]>>5)&63,63,v.green)|
                    pack(src[x]&31,31,v.blue)|pack(1,1,v.transp);
                std::memcpy(dst+x*(v.bits_per_pixel/8),&rgb,v.bits_per_pixel/8);
            }
        }
    }
    ~Impl(){if(addr)munmap(addr,f.smem_len);if(fd>=0)close(fd);}
#elif defined(PULSE_HEADLESS_ONLY)
    void openPanel(){throw std::runtime_error("Test build requires --headless or --bridge");}
    void present(){}
#else
    SDL_Window* window=nullptr;
    SDL_Renderer* renderer=nullptr;
    SDL_Texture* texture=nullptr;
    void openPanel(){
        SDL_SetMainReady();
        if(SDL_Init(SDL_INIT_VIDEO))throw std::runtime_error(SDL_GetError());
        SDL_SetHint(SDL_HINT_RENDER_SCALE_QUALITY,"nearest");
        const int zoom=std::getenv("PULSE_ZOOM")?std::clamp(std::atoi(std::getenv("PULSE_ZOOM")),1,6):3;
        window=SDL_CreateWindow("PULSE  /  CardputerZero",SDL_WINDOWPOS_CENTERED,SDL_WINDOWPOS_CENTERED,WIDTH*zoom,HEIGHT*zoom,SDL_WINDOW_SHOWN);
        if(window)renderer=SDL_CreateRenderer(window,-1,0);
        if(renderer)texture=SDL_CreateTexture(renderer,SDL_PIXELFORMAT_RGB565,SDL_TEXTUREACCESS_STREAMING,WIDTH,HEIGHT);
        if(!texture)throw std::runtime_error(SDL_GetError());
    }
    void present(){
        if(!texture)return;
        SDL_UpdateTexture(texture,nullptr,frame.data(),WIDTH*2);
        SDL_RenderCopy(renderer,texture,nullptr,nullptr);
        SDL_RenderPresent(renderer);
    }
    ~Impl(){if(texture)SDL_DestroyTexture(texture);if(renderer)SDL_DestroyRenderer(renderer);
        if(window)SDL_DestroyWindow(window);
        SDL_Quit();}
#endif
    void initialize(Painter& paint,bool headless){
        if(!headless)openPanel();
        lv_init();
        lv_tick_set_cb(ticks);
        display=lv_display_create(WIDTH,HEIGHT);
        lv_display_set_color_format(display,LV_COLOR_FORMAT_RGB565);
        lv_display_set_user_data(display,this);
        lv_display_set_buffers(display,draw.data(),nullptr,draw.size()*2,LV_DISPLAY_RENDER_MODE_FULL);
        lv_display_set_flush_cb(display,[](lv_display_t* d,const lv_area_t* r,uint8_t* pixels){
            auto self=static_cast<Impl*>(lv_display_get_user_data(d));
            const size_t count=r->x2-r->x1+1;
            for(int y=r->y1;y<=r->y2;y++){
                std::memcpy(self->frame.data()+WIDTH*y+r->x1,pixels,count*2);pixels+=count*2;
            }
            if(lv_display_flush_is_last(d))self->present();
            lv_display_flush_ready(d);
        });
        auto screen=lv_display_get_screen_active(display);
        lv_obj_remove_style_all(screen);
        lv_obj_remove_flag(screen,LV_OBJ_FLAG_SCROLLABLE);
        canvas=lv_canvas_create(screen);
        lv_obj_remove_style_all(canvas);
        lv_canvas_set_buffer(canvas,paint.pixels.data(),WIDTH,HEIGHT,LV_COLOR_FORMAT_RGB565);
        lv_obj_set_size(canvas,WIDTH,HEIGHT);
        lv_obj_set_pos(canvas,0,0);
    }
};
Display::Display(Painter& paint,bool headless):p(std::make_unique<Impl>()){p->initialize(paint,headless);}
Display::~Display(){lv_display_delete(p->display);lv_deinit();}
const Pixels& Display::pixels()const{return p->frame;}
void Display::render(){lv_obj_invalidate(p->canvas);lv_refr_now(p->display);}
