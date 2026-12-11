#!/usr/bin/env python3
"""send_js.py - send a JS payload to the Remote JS Loader and print the log
output it streams back.

Usage:
  python send_js.py <console-ip> [port] file.js

The payload is sent as-is; if it uses top-level await, wrap it in your own
async IIFE. The loader reads until the client
half-closes, so we shutdown(WR) after sending, then read until close/timeout.
"""
import socket
import sys
from pathlib import Path

TIMEOUT = 120



def main():
    args = sys.argv[1:]
    if not args:
        print(__doc__)
        sys.exit(1)
    host = args[0]
    port = 9026
    rest = args[1:]
    if rest and rest[0].isdigit():
        port = int(rest[0])
        rest = rest[1:]
    if rest:
        print(__doc__)
        sys.exit(1)
    s_code = socket.create_connection((host, port), timeout=8)
    
    code = open("./world_installer.js", encoding="utf-8").read()
    print("sending")
    s_code.sendall(code.encode())
    world_port = 9027
    s_code.shutdown(socket.SHUT_WR)
    data = b""

    data += s_code.recv(65536)


    s = socket.create_connection((host, world_port), timeout=TIMEOUT)
    for path in Path("../save").rglob("*"):
        if path.is_file():
            file_path = str(path.relative_to("../save").as_posix()).encode()
            print(f"sending {file_path}")
            s.sendall(len(file_path).to_bytes(8, "little"))
            s.sendall(file_path)

            with open(path, "rb") as f:
                file_data = f.read()
                s.sendall(len(file_data).to_bytes(8, "little"))
                s.sendall(file_data)
    s.shutdown(socket.SHUT_WR)
    s.close()
    s_code.settimeout(TIMEOUT)
    try:
        while True:
            chunk = s_code.recv(65536)
            if not chunk:
                break
            data += chunk
    except socket.timeout:
        pass
    print(data.decode("utf-8", "ignore"))
    s_code.shutdown(socket.SHUT_WR)
    s_code.close()
    
    print("done sending")



if __name__ == "__main__":
    main()
