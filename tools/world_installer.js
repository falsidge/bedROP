(async () => {

  const F_fopen = sdk_base + 0x56de90n;
  const F_fwrite = sdk_base + 0x646770n;
  const F_fclose = sdk_base + 0x595b00n;
  const F_commitSaveData = sdk_base + 0xab580n;
  const F_mkdir = sdk_base + 0x094be0n;
  function fopen(filename, mode) {
    const filename_addr = alloc_string(filename);
    const mode_addr = alloc_string(mode);
    const ret = call_rop(F_fopen, filename_addr, mode_addr);
    free(filename_addr);
    free(mode_addr);
    return ret;
  }
  function fwrite(ptr, size, nmemb, stream) {
    return call_rop(F_fwrite, ptr, BigInt(size), BigInt(nmemb), stream);
  }

  function fclose(stream) {
    return call_rop(F_fclose, stream);
  }

  function commitSaveData(mount) {
    const mount_addr = alloc_string(mount);
    const ret = call_rop(F_commitSaveData, mount_addr);
    free(mount_addr);
    return ret;
  }
  function mkdir(path) {
    const path_addr = alloc_string(path);
    const ret = call_rop(F_mkdir, path_addr);
    free(path_addr);
    return ret;
  }
  function base64ToUint8Array(base64) {
    const chars =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const lookup = new Uint8Array(128);
    for (let i = 0; i < chars.length; i++) lookup[chars.charCodeAt(i)] = i;

    const clean = base64.replace(/[\s=]/g, "");
    const byteLength = (clean.length * 3) >> 2;
    const bytes = new Uint8Array(byteLength);

    let p = 0;
    for (let i = 0; i < clean.length; i += 4) {
      const c1 = lookup[clean.charCodeAt(i)];
      const c2 = lookup[clean.charCodeAt(i + 1)];
      const c3 = lookup[clean.charCodeAt(i + 2)];
      const c4 = lookup[clean.charCodeAt(i + 3)];

      bytes[p++] = (c1 << 2) | (c2 >> 4);
      if (i + 2 < clean.length) bytes[p++] = ((c2 & 15) << 4) | (c3 >> 2);
      if (i + 3 < clean.length) bytes[p++] = ((c3 & 3) << 6) | c4;
    }
    return bytes;
  }
  const sockaddr_in2 = malloc(16);
  const enable2 = malloc(4);

  WORLD_PORT = 9027;
  function create_socket2() {
    for (let i = 0; i < 16; i++) write8(sockaddr_in2 + BigInt(i), 0);

    const sock_fd = socket(AF_INET, SOCK_STREAM, 0);
    if (sock_fd === -1n) {
      throw new Error("Socket creation failed: " + toHex(sock_fd));
    }

    write32(enable2, 1);
    setsockopt(sock_fd, SOL_SOCKET, SO_REUSEADDR, enable2, 4);

    write8(sockaddr_in2, 16n);
    write8(sockaddr_in2 + 1n, 2n);
    write16(
      sockaddr_in2 + 2n,
      BigInt(((WORLD_PORT & 0xff) << 8) | (WORLD_PORT >> 8)),
    );
    write32(sockaddr_in2 + 4n, 0n);

    const bind_ret = bind(sock_fd, sockaddr_in2, 16);
    if (bind_ret === -1n) {
      close(sock_fd);
      throw new Error("Bind failed: " + toHex(bind_ret));
    }

    const listen_ret = listen(sock_fd, 3);
    if (listen_ret === -1n) {
      close(sock_fd);
      throw new Error("Listen failed: " + toHex(listen_ret));
    }

    return sock_fd;
  }
  let fileNum = 0;
  const sock_fd2 = create_socket2();
  const addrlen2 = malloc(8);
  write32(addrlen2, 16);

  const client_fd2 = accept(sock_fd2, sockaddr_in2, addrlen2);
  if (client_fd2 === -1n) {
    throw new Error("Accept failed: " + toHex(client_fd2));
  }
  // TCP is a stream: a single recv may return fewer bytes than requested.
  // Loop until exactly len bytes are read; returns -1n on error, 0n on close.
  function recv_all(fd, buf, len) {
    let total = 0n;
    const want = BigInt(len);
    while (total < want) {
      const n = recv(fd, buf + total, want - total, 0);
      if (n <= 0n) {
        return n;
      }
      total += n;
    }
    return total;
  }

  const filename_buf = malloc(0x200);
  const length_buf = malloc(0x200);
  const CHUNK_SIZE = 0x10000;
  const data_ptr = malloc(CHUNK_SIZE);
  while (true) {
    const bytes_read = recv_all(client_fd2, length_buf, 8);
    if (bytes_read <= 0n) {
      break;
    }
    const filename_len = Number(read64(length_buf));
    if (filename_len === 0) {
      break;
    }
    if (filename_len > 0x200) {
      throw new Error("Invalid filename length: " + filename_len);
    }

    const bytes_read2 = recv_all(client_fd2, filename_buf, filename_len);
    const total_read = Number(bytes_read2);
    if (total_read <= 0) {
      break;
    }
    const namebytes = new Array(total_read);
    for (let i = 0; i < total_read; i++) {
      namebytes[i] = Number(read8(filename_buf + BigInt(i)));
    }
    const filename = bytes_to_string(namebytes);
    await log(`Installing file: ${filename} (${fileNum})`);
    // await log(`Installing file: ${filename} (${fileNum})`);
    const path_dirs = filename.split("/");
    let current_path = "user0:/";
    for (let i = 0; i < path_dirs.length - 1; i++) {
      current_path += path_dirs[i] + "/";
      mkdir(current_path);
    }
    const file = fopen("user0:/" + filename, "wb");
    const bytes_read3 = recv_all(client_fd2, length_buf, 8);
    if (bytes_read3 <= 0n) {
      throw new Error("Failed to receive file data length: " + toHex(bytes_read3));
    }
    let remaining = Number(read64(length_buf));
    while (remaining > 0) {
      const chunk = Math.min(remaining, CHUNK_SIZE);
      const got = recv_all(client_fd2, data_ptr, chunk);
      if (got <= 0n) {
        fclose(file);
        throw new Error("Failed to receive file data: " + toHex(got));
      }
      fwrite(data_ptr, 1, got, file);
      remaining -= Number(got);
    }
    fclose(file);
    fileNum++;
  }
  free(data_ptr);
  await log("Finished installing files");
  close(client_fd2);
  close(sock_fd2);
  commitSaveData("user0");
})();
