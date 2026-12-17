#pragma once
#include "paint.hpp"
#include "hardware.hpp"
#include <memory>
#include <string>
#include <vector>
class Runtime {
    struct Engine;
    std::unique_ptr<Engine> engine;
public:
    Runtime(const std::string& root,Painter&,Hardware&,std::string savePath);
    ~Runtime();
    std::string call(const char* method,const std::vector<std::string>& args={});
    std::string saved() const;
    bool quitting=false;
};
