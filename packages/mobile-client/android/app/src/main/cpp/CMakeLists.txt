cmake_minimum_required(VERSION 3.22)
project(actualsqlite C)

# SQLITE_DIR holds the sqlite source that app/build.gradle downloads
add_library(actualsqlite SHARED sqlite_jni.c ${SQLITE_DIR}/sqlite3.c)
target_include_directories(actualsqlite PRIVATE ${SQLITE_DIR})
target_compile_definitions(actualsqlite PRIVATE
  SQLITE_THREADSAFE=1
  SQLITE_DEFAULT_MEMSTATUS=0
  SQLITE_OMIT_DEPRECATED
  SQLITE_OMIT_LOAD_EXTENSION
  # An app has no temp folder sqlite would find by itself
  SQLITE_TEMP_STORE=3)
target_compile_options(actualsqlite PRIVATE -O2)
