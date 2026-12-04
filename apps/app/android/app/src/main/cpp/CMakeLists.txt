# LLM 코치용 JNI 래퍼. llama.cpp 스냅드래곤 빌드(.so)를 IMPORTED로 링크한다.
# LLAMA_DIR은 app/build.gradle이 넘긴다(기본: D:/work-out-mate-data/llm/android_sd/llama-b12950).
cmake_minimum_required(VERSION 3.22.1)
project(wom_llm CXX)

if(NOT LLAMA_DIR)
  set(LLAMA_DIR "D:/work-out-mate-data/llm/android_sd/llama-b12950")
endif()
set(LLAMA_LIB_DIR "${LLAMA_DIR}/lib")

foreach(name llama ggml ggml-base)
  add_library(${name} SHARED IMPORTED)
  set_target_properties(${name} PROPERTIES IMPORTED_LOCATION "${LLAMA_LIB_DIR}/lib${name}.so")
endforeach()

add_library(llm_jni SHARED llm_jni.cpp)
target_compile_features(llm_jni PRIVATE cxx_std_17)
target_include_directories(llm_jni PRIVATE "${LLAMA_DIR}/include")
# llama_batch_get_one·llama_decode는 이 버전에서 deprecated 표시만 붙었고 동작한다.
target_compile_options(llm_jni PRIVATE -Wall -Wno-deprecated-declarations)
target_link_libraries(llm_jni llama ggml ggml-base android log)
