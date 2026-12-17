#include "paint.hpp"
#include <ft2build.h>
#include FT_FREETYPE_H
#include FT_OUTLINE_H
#include <png.h>
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdlib>
#include <iostream>
#include <map>
#include <set>
#include <stdexcept>
#include <unordered_map>
#include <utility>
#include <vector>
// libwebp.so.7 is part of the device image. Only these public C entry points
// are needed, so cross builds don't require a full WebP development package.
extern "C" unsigned char* WebPDecodeRGBA(const unsigned char*,size_t,int*,int*);
extern "C" void WebPFree(void*);
namespace {
int channel(int n,int shift){return n>>shift & 255;}
uint16_t rgb565(int color) {return uint16_t((color>>8&0xf800)|(color>>5&0x7e0)|(color>>3&31));}
int rgb888(uint16_t p){
    return (int(p>>11)*255/31<<16)|((p>>5&63)*255/63<<8)|(p&31)*255/31;
}
int blend(int a,int b,int opacity){
    int color=0;
    for(int s:{0,8,16})color|=((channel(a,s)*(255-opacity)+channel(b,s)*opacity+127)/255)<<s;
    return color;
}
struct Glyph { int advance=0,left=0,top=0,w=0,h=0;std::vector<uint8_t> mask; };
struct Sprite {int w,h; std::vector<uint32_t> pixels;};
std::vector<uint32_t> unicode(const std::string& s){
    std::vector<uint32_t> out;
    out.reserve(s.size());
    for(size_t i=0;i<s.size();){
        const auto lead=uint8_t(s[i++]);
        if(lead<128){out.push_back(lead);continue;}
        int n=lead>=240?3:lead>=224?2:1;
        uint32_t c=lead&((1u<<(6-n))-1);
        while(n-- && i<s.size())c=c<<6|(uint8_t(s[i++])&63);
        out.push_back(c);
    }
    return out;
}
std::string setting(const char* env,const std::string& fallback){
    auto v=std::getenv(env);
    return v&&*v?v:fallback;
}
}
void writePng(const std::string& path,const Pixels& pixels,int w,int h){
    if(size_t(w*h)!=pixels.size())throw std::logic_error("invalid PNG geometry");
    png_image image{};
    image.version=PNG_IMAGE_VERSION;image.width=w;image.height=h;image.format=PNG_FORMAT_RGB;
    std::vector<uint8_t> rgb;
    rgb.reserve(pixels.size()*3);
    for(auto p:pixels) {
        const int c=rgb888(p);
        for(int s:{16,8,0})rgb.push_back(channel(c,s));
    }
    if(!png_image_write_to_file(&image,path.c_str(),0,rgb.data(),0,nullptr))
        throw std::runtime_error("PNG write failed: "+path);
}
struct Painter::Cache {
    std::string root;
    FT_Library lib=nullptr;
    FT_Face latin=nullptr,zh=nullptr;
    std::unordered_map<uint64_t,Glyph> glyphs;
    std::map<std::string,Sprite> sprites;
    std::set<uint32_t> unknown;
    bool diagnostics=std::getenv("PULSE_DIAGNOSTICS")!=nullptr;
    explicit Cache(std::string dir):root(std::move(dir)){
        if(FT_Init_FreeType(&lib))throw std::runtime_error("FreeType init");
        const std::string fonts=setting("PULSE_FONTS","/usr/share/APPLaunch/share/font");
        std::vector<std::string> latinPaths={setting("PULSE_LATIN_FONT",fonts+"/DejaVuSans.ttf"),
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
            root+"/../../Launcher/projects/APPLaunch/APPLaunch/share/font/DejaVuSans.ttf"};
        for(const auto& path:latinPaths)if(!FT_New_Face(lib,path.c_str(),0,&latin))break;
        const std::vector<std::string> paths={setting("PULSE_CJK_FONT",fonts+"/NotoSansCJK-Regular.ttc"),
            fonts+"/NotoSansCJKsc-Regular.otf","/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
            root+"/../../Launcher/projects/APPLaunch/APPLaunch/share/font/NotoSansCJK-Regular.ttc"};
        for(const auto& path:paths){
            FT_Face face=nullptr;
            for(int i=0;i<12;i++){
                if(FT_New_Face(lib,path.c_str(),i,&face))break;
                const std::string family=face->family_name?face->family_name:"";
                if(family=="Noto Sans CJK SC"||family=="Noto Sans SC"){zh=face;break;}
                FT_Done_Face(face);
            }
            if(zh)break;
        }
        if(!latin||!zh)throw std::runtime_error("Need DejaVu Sans and Noto Sans CJK SC (set PULSE_FONTS)");
    }
    ~Cache(){FT_Done_Face(latin);FT_Done_Face(zh);FT_Done_FreeType(lib);}
    const Glyph& glyph(uint32_t cp,int size,bool b){
        const auto key=(uint64_t(cp)<<8)|(size<<1)|int(b);
        const auto it=glyphs.find(key);if(it!=glyphs.end())return it->second;
        auto face=(cp<0x2e80&&FT_Get_Char_Index(latin,cp))?latin:zh;
        if(!FT_Get_Char_Index(face,cp)){
            if(unknown.insert(cp).second)std::cerr<<"No glyph U+"<<std::hex<<cp<<std::dec<<"\n";
            cp='?';face=latin;
        }
        FT_Set_Pixel_Sizes(face,0,size);
        if(FT_Load_Char(face,cp,FT_LOAD_TARGET_LIGHT|FT_LOAD_NO_BITMAP))throw std::runtime_error("Font raster failure");
        const auto slot=face->glyph;
        if(b&&slot->format==FT_GLYPH_FORMAT_OUTLINE)
            FT_Outline_EmboldenXY(&slot->outline,size>=22?63:28,size>=22?40:14);
        if(FT_Render_Glyph(slot,FT_RENDER_MODE_NORMAL))throw std::runtime_error("Glyph raster failure");
        Glyph g;
        g.advance=int((slot->advance.x+32)/64);g.left=slot->bitmap_left;g.top=slot->bitmap_top;
        g.w=slot->bitmap.width;g.h=slot->bitmap.rows;
        for(int row=0;row<g.h;row++){
            auto start=slot->bitmap.buffer+row*slot->bitmap.pitch;
            g.mask.insert(g.mask.end(),start,start+g.w);
        }
        return glyphs.emplace(key,std::move(g)).first->second;
    }
    const Sprite& sprite(const std::string& name,int w,int h,bool fill) {
        if(name.empty()||name.find_first_not_of("abcdefghijklmnopqrstuvwxyz0123456789_-")!=name.npos)
            throw std::runtime_error("Bad sprite id");
        auto key=name+"/"+std::to_string(w)+"/"+std::to_string(h)+(fill?"c":"f");
        auto it=sprites.find(key);if(it!=sprites.end())return it->second;
        auto path=root+"/assets/art/"+name+".webp";
        auto f=std::fopen(path.c_str(),"rb");
        if(!f)throw std::runtime_error("Missing card art "+path);
        std::fseek(f,0,SEEK_END);long len=std::ftell(f);std::rewind(f);
        if(len<=0||len>4000000){std::fclose(f);throw std::runtime_error("Invalid sprite length");}
        std::vector<uint8_t> bytes(len);
        auto read=std::fread(bytes.data(),1,len,f);std::fclose(f);
        int sw=0,sh=0;
        std::unique_ptr<uint8_t,decltype(&WebPFree)> src(WebPDecodeRGBA(bytes.data(),read,&sw,&sh),WebPFree);
        if(!src)throw std::runtime_error("Failed to decode "+name);
        double scale=fill?std::max(double(w)/sw,double(h)/sh):std::min(double(w)/sw,double(h)/sh);
        const int tw=std::min(w,int(std::lround(sw*scale))),th=std::min(h,int(std::lround(sh*scale)));
        Sprite s{tw,th,{}};s.pixels.reserve(tw*th);
        const int n=std::clamp(int(std::ceil(1/scale)),1,12);
        // Average premultiplied samples: transparent art retains clean edges
        // even at the 19 px used on a full seven-unit board.
        for(int y=0;y<th;y++)for(int x=0;x<tw;x++){
            unsigned r=0,g=0,b=0,a=0;
            for(int i=0;i<n;i++)for(int j=0;j<n;j++){
                const int sx=std::clamp(int((x+(j+.5)/n-tw*.5)/scale+sw*.5),0,sw-1);
                const int sy=std::clamp(int((y+(i+.5)/n-th*.5)/scale+sh*.5),0,sh-1);
                const auto p=src.get()+4*(sy*sw+sx);
                r+=p[0]*p[3];g+=p[1]*p[3];b+=p[2]*p[3];a+=p[3];
            }
            s.pixels.push_back(a?((a/(n*n))<<24)|(r/a<<16)|(g/a<<8)|(b/a):0);
        }
        if(sprites.size()>164)sprites.clear();
        return sprites.emplace(key,std::move(s)).first->second;
    }
};
Painter::Painter(std::string root):cache(std::make_unique<Cache>(std::move(root))),pixels(WIDTH*HEIGHT){}
Painter::~Painter()=default;
void Painter::size(int w,int h){width=w;height=h;pixels.assign(w*h,0);}
int Painter::missing()const{return int(cache->unknown.size());}
void Painter::pixel(int x,int y,int c,int a) {
    if(unsigned(x)>=unsigned(width)||unsigned(y)>=unsigned(height)||a<=0)return;
    auto& p=pixels[y*width+x];
    p=rgb565(a>=255?c:blend(rgb888(p),c,a));
}
void Painter::box(int x,int y,int w,int h,int c,int r,int a){
    if(w<=0||h<=0)return;
    r=std::clamp(r,0,std::min(w,h)/2);
    for(int j=std::max(0,-y);j<std::min(h,height-y);j++){
        const double dy=r-std::min(j,h-1-j)-.5;
        const int inset=dy<=0?0:int(std::lround(r-std::sqrt(r*r-dy*dy)));
        int left=std::max(0,x+inset),right=std::min(width,x+w-inset);
        if(right<=left)continue;
        if(a>=255)std::fill_n(pixels.begin()+(y+j)*width+left,right-left,rgb565(c));
        else for(int i=left;i<right;i++)pixel(i,y+j,c,a);
    }
}
void Painter::gradient(int top,int bottom){
    for(int y=0;y<height;y++)box(0,y,width,1,blend(top,bottom,y*255/(height-1)));
}
void Painter::line(int x0,int y0,int x1,int y1,int c,int thickness,int alpha){
    int steps=std::max(std::abs(x1-x0),std::abs(y1-y0));
    for(int i=0;i<=steps;i++){
        const double f=double(i)/std::max(steps,1);
        box(int(std::lround(x0+f*(x1-x0)))-thickness/2,int(std::lround(y0+f*(y1-y0)))-thickness/2,
            thickness,thickness,c,thickness/2,alpha);
    }
}
void Painter::art(const std::string& id,int x,int y,int w,int h,int angle,int alpha,bool fill){
    if(w<1||h<1||w>512||h>512)return;
    const auto& s=cache->sprite(id,w,h,fill);
    const double rad=angle*.0174532925199433,co=std::cos(rad),si=std::sin(rad);
    const int pad=angle?(s.w+s.h)/3:0;
    for(int j=-pad;j<s.h+pad;j++)for(int i=-pad;i<s.w+pad;i++){
        int u=i,v=j;
        if(angle){
            const double dx=i-s.w*.5,dy=j-s.h*.5;
            u=int(std::lround(dx*co+dy*si+s.w*.5));v=int(std::lround(dy*co-dx*si+s.h*.5));
            if(unsigned(u)>=unsigned(s.w)||unsigned(v)>=unsigned(s.h))continue;
        }
        const auto p=s.pixels[v*s.w+u];
        pixel(x+(w-s.w)/2+i,y+(h-s.h)/2+j,p&0xffffff,int(p>>24)*alpha/255);
    }
}
int Painter::measure(const std::string& str,int size,bool bold) {
    int w=0;for(auto c:unicode(str))w+=cache->glyph(c,size,bold).advance;
    return w;
}
int Painter::text(const std::string& str,int x,int y,int size,int color,int maxWidth,int align,bool bold){
    auto chars=unicode(str);
    int w=measure(str,size,bold);
    if(maxWidth>0&&w>maxWidth) {
        if(cache->diagnostics)std::cerr<<"Truncate "<<w<<" > "<<maxWidth<<" at "<<x<<","<<y<<" "<<str<<"\n";
        int dots=cache->glyph(0x2026,size,bold).advance;
        while(!chars.empty()&&w+dots>maxWidth){w-=cache->glyph(chars.back(),size,bold).advance;chars.pop_back();}
        if(dots<=maxWidth){chars.push_back(0x2026);w+=dots;}
    }
    if(align==1)x-=w/2;else if(align==2)x-=w;
    if(cache->diagnostics && (x<0 || x+w>width || y<0 || y+size>height))
        std::cerr<<"Bounds "<<x<<","<<y<<" "<<w<<"x"<<size<<" "<<str<<"\n";
    int baseline=y+int(std::lround(size*.86));
    for(auto cp:chars) {
        auto& g=cache->glyph(cp,size,bold);
        for(int j=0;j<g.h;j++)for(int i=0;i<g.w;i++)
            pixel(x+g.left+i,baseline-g.top+j,color,g.mask[j*g.w+i]);
        x+=g.advance;
    }
    return w;
}
