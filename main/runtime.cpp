#include "runtime.hpp"
#include <quickjs.h>
#include <cstdio>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <stdexcept>
namespace {
std::string readText(const std::string& path,size_t limit=1024*1024){
    std::ifstream f(path,std::ios::binary|std::ios::ate);
    if(!f||f.tellg()<0||size_t(f.tellg())>limit)throw std::runtime_error("Cannot read "+path);
    std::string result(size_t(f.tellg()),'\0');f.seekg(0);
    if(!f.read(result.data(),result.size()))throw std::runtime_error("Short read "+path);
    return result;
}
std::string jsText(JSContext* ctx,JSValueConst v){
    size_t n=0;const char* c=JS_ToCStringLen(ctx,&n,v);if(!c)return {};
    std::string s(c,n);JS_FreeCString(ctx,c);return s;
}
[[noreturn]] void jsError(JSContext* ctx,const std::string& src){
    auto e=JS_GetException(ctx);
    auto stack=JS_GetPropertyStr(ctx,e,"stack");
    auto message=src+": "+jsText(ctx,e)+"\n"+jsText(ctx,stack);
    JS_FreeValue(ctx,stack);JS_FreeValue(ctx,e);
    throw std::runtime_error(message);
}
}
struct Runtime::Engine {
    JSRuntime* vm;
    JSContext* ctx;
    JSValue game=JS_UNDEFINED;
    Painter& painter;
    Hardware& hardware;
    Runtime& owner;
    std::string savePath;
    Engine(Runtime& r,Painter& p,Hardware& hw,std::string path):vm(JS_NewRuntime()),ctx(nullptr),painter(p),hardware(hw),owner(r),savePath(std::move(path)){
        if(!vm)throw std::bad_alloc();
        JS_SetMemoryLimit(vm,32*1024*1024);
        JS_SetMaxStackSize(vm,768*1024);
        ctx=JS_NewContext(vm);
        if(!ctx){JS_FreeRuntime(vm);throw std::bad_alloc();}
        JS_SetContextOpaque(ctx,this);
    }
    ~Engine(){JS_FreeValue(ctx,game);JS_FreeContext(ctx);JS_FreeRuntime(vm);}
    bool save(const std::string& value){
        if(savePath.empty())return true;
        if(value.size()>65536)return false;
        std::error_code ec;
        std::filesystem::create_directories(std::filesystem::path(savePath).parent_path(),ec);
        if(ec)return false;
        std::string tmp=savePath+".tmp";
        std::ofstream out(tmp,std::ios::trunc|std::ios::binary);
        out<<value;out.close();
        std::filesystem::permissions(tmp,std::filesystem::perms::owner_read|std::filesystem::perms::owner_write,ec);
        if(!out||ec||std::rename(tmp.c_str(),savePath.c_str())!=0){
            std::remove(tmp.c_str());
            return false;
        }
        return true;
    }
    static JSValue host(JSContext* context,JSValueConst,int argc,JSValueConst* argv,int op){
        auto& self=*static_cast<Engine*>(JS_GetContextOpaque(context));
        auto& p=self.painter;
        auto num=[&](int i,int fallback=0){
            if(i>=argc||JS_IsUndefined(argv[i]))return fallback;
            int32_t n=0;JS_ToInt32(context,&n,argv[i]);return int(n);
        };
        auto str=[&](int i){return i<argc?jsText(context,argv[i]):std::string{};};
        try{
            switch(op){
            case 0:p.box(num(0),num(1),num(2),num(3),num(4),num(5),num(6,255));break;
            case 1:p.line(num(0),num(1),num(2),num(3),num(4),num(5,1),num(6,255));break;
            case 2:p.gradient(num(0),num(1));break;
            case 3:p.art(str(0),num(1),num(2),num(3),num(4),num(5),num(6,255),num(7));break;
            case 4:return JS_NewInt32(context,p.text(str(0),num(1),num(2),num(3,12),num(4),num(5),num(6),num(7)));
            case 5:return JS_NewInt32(context,p.measure(str(0),num(1,12),num(2)));
            case 6:self.hardware.configure(num(0),num(1));break;
            case 7:self.hardware.send(str(0));break;
            case 8:return JS_NewBool(context,self.save(str(0)));
            case 9:self.owner.quitting=true;break;
            }
            return JS_UNDEFINED;
        }catch(const std::exception& e){return JS_ThrowInternalError(context,"%s",e.what());}
    }
    void load(const std::string& root){
        auto global=JS_GetGlobalObject(ctx),h=JS_NewObject(ctx);
        int number=0;
        for(auto name:{"box","line","gradient","art","text","measure","cap","tx","save","exit"})
            JS_SetPropertyStr(ctx,h,name,JS_NewCFunctionMagic(ctx,host,name,0,JS_CFUNC_generic_magic,number++));
        JS_SetPropertyStr(ctx,global,"H",h);JS_FreeValue(ctx,global);
        for(auto name:{"utf8","web/data","web/engine","web/readers","web/nfc","match","link","app","view"}){
            auto path=root+"/game/"+name+".js";auto source=readText(path);
            auto r=JS_Eval(ctx,source.c_str(),source.size(),path.c_str(),JS_EVAL_TYPE_GLOBAL);
            if(JS_IsException(r))jsError(ctx,path);
            JS_FreeValue(ctx,r);
        }
        global=JS_GetGlobalObject(ctx);game=JS_GetPropertyStr(ctx,global,"Pulse");JS_FreeValue(ctx,global);
    }
};
Runtime::Runtime(const std::string& root,Painter& paint,Hardware& hw,std::string path):
    engine(std::make_unique<Engine>(*this,paint,hw,std::move(path))){engine->load(root);}
Runtime::~Runtime()=default;
std::string Runtime::saved()const{
    if(engine->savePath.empty())return {};
    try{return readText(engine->savePath,65536);}catch(...){return {};}
}
std::string Runtime::call(const char* method,const std::vector<std::string>& args){
    auto ctx=engine->ctx;
    JSValue fn=JS_GetPropertyStr(ctx,engine->game,method);
    std::vector<JSValue> a;
    for(auto& s:args)a.push_back(JS_NewStringLen(ctx,s.data(),s.size()));
    auto r=JS_Call(ctx,fn,engine->game,int(a.size()),a.data());
    for(auto v:a)JS_FreeValue(ctx,v);
    JS_FreeValue(ctx,fn);
    if(JS_IsException(r))jsError(ctx,method);
    auto out=JS_IsUndefined(r)?std::string{}:jsText(ctx,r);
    JS_FreeValue(ctx,r);
    return out;
}
