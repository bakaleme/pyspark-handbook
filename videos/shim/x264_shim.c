/* The prebuilt fframes ffmpeg was compiled against x264 build 163, but this
   system ships build 165. x264's public API is unchanged between them, so we
   forward the versioned entry point to the system library. */
#include <dlfcn.h>
#include <stdio.h>

typedef void *(*open_fn)(void *);

void *x264_encoder_open_163(void *params) {
    static open_fn real = NULL;
    if (!real) {
        void *handle = dlopen("libx264.so.165", RTLD_NOW | RTLD_GLOBAL);
        if (!handle) {
            fprintf(stderr, "x264 shim: cannot open libx264.so.165: %s\n", dlerror());
            return NULL;
        }
        real = (open_fn)dlsym(handle, "x264_encoder_open_165");
        if (!real) {
            fprintf(stderr, "x264 shim: x264_encoder_open_165 not found\n");
            return NULL;
        }
    }
    return real(params);
}
