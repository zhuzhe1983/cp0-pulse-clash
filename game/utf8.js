// QuickJS does not ship browser UTF-8 codecs. The web NFC reader needs both.
if (typeof TextEncoder === 'undefined') {
  globalThis.TextEncoder = class {
    encode(s) {
      const bytes = [];
      for (const ch of String(s)) {
        let p = ch.codePointAt(0);
        if (p >= 0xd800 && p <= 0xdfff) p = 0xfffd;
        if (p < 128) bytes.push(p);
        else if (p < 2048) bytes.push(192 | p >> 6, 128 | p & 63);
        else if (p < 65536) bytes.push(224 | p >> 12, 128 | p >> 6 & 63, 128 | p & 63);
        else bytes.push(240 | p >> 18, 128 | p >> 12 & 63, 128 | p >> 6 & 63, 128 | p & 63);
      }
      return Uint8Array.from(bytes);
    }
  };
  globalThis.TextDecoder = class {
    decode(v) {
      const bytes = v instanceof Uint8Array ? v : new Uint8Array(v);
      return decodeURIComponent(Array.from(bytes, b => '%' + b.toString(16).padStart(2,'0')).join(''));
    }
  };
}
