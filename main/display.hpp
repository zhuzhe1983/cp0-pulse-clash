#pragma once
#include "paint.hpp"
#include <memory>
class Display {
    struct Impl;
    std::unique_ptr<Impl> p;
public:
    Display(Painter&,bool headless);
    ~Display();
    void render();
    const Pixels& pixels()const;
};
