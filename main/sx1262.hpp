#pragma once
#include "radio.hpp"
class RadioLibHal;
std::unique_ptr<Radio> openGameModem(int band,RadioLibHal& hal);
