#pragma once
// Keep vendor diagnostics local. PULSE displays actionable exceptions in its UI.
#include <cstdio>
namespace cap_log {
template<class... Args> void info(const char*, const Args&...) {}
template<class... Args> void debug(const char*, const Args&...) {}
template<class... Args> void warn(const char* format, const Args&...) { std::fprintf(stderr, "[Cap] %s\n",format); }
template<class... Args> void error(const char* format, const Args&... args) { warn(format,args...); }
}
