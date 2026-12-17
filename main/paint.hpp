#pragma once
#include <cstdint>
#include <memory>
#include <string>
#include <vector>
constexpr int WIDTH=320, HEIGHT=170;
using Pixels=std::vector<uint16_t>;
void writePng(const std::string& path,const Pixels& pixels,int w=WIDTH,int h=HEIGHT);
class Painter {
    struct Cache;
    std::unique_ptr<Cache> cache;
    void pixel(int x,int y,int color,int alpha=255);
public:
    Pixels pixels;
    int width=WIDTH,height=HEIGHT;
    explicit Painter(std::string root);
    ~Painter();
    void size(int w,int h);
    void box(int x,int y,int w,int h,int color,int radius=0,int opacity=255);
    void line(int x0,int y0,int x1,int y1,int color,int thickness=1,int alpha=255);
    void gradient(int a,int b);
    void art(const std::string& id,int x,int y,int w,int h,int angle,int alpha,bool fill);
    int measure(const std::string& str,int size,bool bold);
    int text(const std::string& str,int x,int y,int size,int color,int maxWidth,int align,bool bold);
    int missing() const;
};
