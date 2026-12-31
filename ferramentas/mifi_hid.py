#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Client for MIFI-HID/1: sends keyboard and mouse events to the computer the modem is plugged into.

Library:  with MifiHid("192.168.80.1", key) as m: m.type("Hello"); m.send("KEYTAP CTRL+S"); m.sync()
Command:  mifi_hid.py type "Hello" | send "KEYTAP CTRL+S" "MOVE 100 0" | status | enable | disable | stdin
The key comes from MIFI_HID_KEY or from ~/.config/mifi-hid.key.
"""
import argparse, hashlib, hmac, itertools, os, pathlib, queue, socket, sys, threading, time, unicodedata


class HidError(Exception):
    pass


def _layouts():
    base = {chr(97 + i): [chr(65 + i)] for i in range(26)}
    base.update({chr(65 + i): ["SHIFT+" + chr(65 + i)] for i in range(26)})
    base.update({c: [c] for c in "0123456789"})
    base.update({" ": ["SPACE"], "\n": ["ENTER"], "\t": ["TAB"]})
    us, br = dict(base), dict(base)

    def pairs(m, plain, shifted, keys):
        for a, b, k in zip(plain, shifted, keys.split()):
            if a != " ": m[a] = [k]
            if b != " ": m[b] = ["SHIFT+" + k]
    digits = "1 2 3 4 5 6 7 8 9 0"
    pairs(us, " " * 10, "!@#$%^&*()", digits)
    pairs(us, "-=[]\\;'`,./", '_+{}|:"~<>?', "MINUS EQUAL LEFTBRACKET RIGHTBRACKET BACKSLASH SEMICOLON APOSTROPHE GRAVE COMMA DOT SLASH")
    pairs(br, " " * 10, "!@#$% &*()", digits)
    pairs(br, "-=[]\\ç',.;/", '_+{}|Ç"<>:?', "MINUS EQUAL RIGHTBRACKET BACKSLASH INTLBACKSLASH SEMICOLON GRAVE COMMA DOT SLASH INTLRO")
    dead = {"\u0301": ("´", "LEFTBRACKET", "aeiouy"), "\u0300": ("`", "SHIFT+LEFTBRACKET", "aeiou"), "\u0303": ("~", "APOSTROPHE", "aon"),
            "\u0302": ("^", "SHIFT+APOSTROPHE", "aeiou"), "\u0308": ("¨", "SHIFT+6", "aeiou")}
    for mark, (alone, key, letters) in dead.items():
        br[alone] = [key, "SPACE"]
        for c in letters + letters.upper():
            br[unicodedata.normalize("NFC", c + mark)] = [key] + base[c]
    return {"us": us, "abnt2": br}


LAYOUTS = _layouts()


class MifiHid:
    """One signed-in connection. Pings by itself, so keys may stay held for as long as the program runs."""

    def __init__(self, host, key, port=8089, timeout=5):
        self.status, self.on_event = {}, None
        self._replies, self._errors, self._n = queue.Queue(), [], itertools.count(1)
        self._lock, self._closed = threading.Lock(), threading.Event()
        self._sock = socket.create_connection((host, port), timeout)
        try:
            self._sock.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
            self._file = self._sock.makefile("r", encoding="utf-8", newline="\n")
            hello = self._file.readline().split()
            if len(hello) != 3 or hello[:2] != ["MIFI-HID", "1"]:
                raise HidError("this is not a MIFI-HID/1 service")
            self._write("AUTH " + hmac.new(key.strip().encode(), hello[2].encode(), hashlib.sha256).hexdigest())
            answer = self._file.readline().strip()
            if answer != "OK":
                raise HidError(answer or "connection closed while signing in")
        except BaseException:
            self._sock.close()
            raise
        self._sock.settimeout(None)
        threading.Thread(target=self._read, daemon=True).start()
        threading.Thread(target=self._ping, daemon=True).start()
        self._refresh()

    def _write(self, line):
        if "\n" in line or "\r" in line:
            raise ValueError("one command per call")
        with self._lock:
            self._sock.sendall(line.encode() + b"\n")

    def _read(self):
        try:
            for line in self._file:
                word, _, rest = line.rstrip("\n").partition(" ")
                if word == "STATUS":
                    self.status = dict(p.split("=", 1) for p in rest.split())
                if word == "ERR":
                    self._errors.append(rest)
                elif word == "EVENT":
                    if self.on_event: self.on_event(rest)
                elif word in ("PONG", "SYNCED") and rest:
                    self._replies.put((word, rest))
        except (OSError, ValueError):
            pass
        self._closed.set()
        self._replies.put(("CLOSED", ""))

    def _ping(self):
        while not self._closed.wait(2):
            try: self._write("PING")
            except OSError: return

    def request(self, line, word, rest=None, timeout=10):
        self._write(line)
        end = time.monotonic() + timeout
        while True:
            try: got = self._replies.get(timeout=max(0, end - time.monotonic()))
            except queue.Empty: raise HidError("no answer to " + line) from None
            if got[0] == "CLOSED":
                self._replies.put(got)
                raise HidError("; ".join(self._errors) or "connection closed")
            if got[0] == word and (rest is None or got[1] == rest):
                return got[1]

    def _refresh(self, command="STATUS"):   # STATUS also comes unasked: the PONG behind it proves ours arrived
        tag = str(next(self._n))
        self._write(command)
        self.request("PING " + tag, "PONG", tag)

    def send(self, *lines):
        """Send commands without waiting. Errors show up in sync()."""
        for line in lines: self._write(line)

    def sync(self, timeout=30):
        """Wait until everything sent so far reached the USB port; raise if any command was refused."""
        tag = str(next(self._n))
        self.request("SYNC " + tag, "SYNCED", tag, timeout)
        errors, self._errors = self._errors, []
        if errors: raise HidError("; ".join(errors))

    def type(self, text, layout="us"):
        """Type text. layout is the one configured on the computer: us or abnt2."""
        text = unicodedata.normalize("NFC", text.replace("\r\n", "\n"))
        missing = sorted({c for c in text if c not in LAYOUTS[layout]})
        if missing: raise HidError("not on the %s layout: %s" % (layout, " ".join(missing)))
        self.send(*("KEYTAP " + k for c in text for k in LAYOUTS[layout][c]))

    def power(self, on, timeout=40):
        """Turn the keyboard and mouse on or off. The USB port reconnects, which takes a few seconds."""
        want, end = "1" if on else "0", time.monotonic() + timeout
        self._refresh("ENABLE" if on else "DISABLE")
        while self.status["switching"] == "1" or (on and self.status["enabled"] == "1" and self.status["usb"] == "disconnected"):
            if time.monotonic() > end: raise HidError("the USB port did not come back")
            time.sleep(0.5); self._refresh()
        if self.status["enabled"] != want: raise HidError("the modem could not make the change")

    def close(self):
        """Close the connection. The modem releases anything still held."""
        try: self._sock.shutdown(socket.SHUT_RDWR)
        except OSError: pass
        self._sock.close()

    def __enter__(self): return self
    def __exit__(self, *_): self.close()


def main():
    p = argparse.ArgumentParser(description="Send keyboard and mouse events to the computer the modem is plugged into.")
    p.add_argument("--host", default="192.168.80.1"); p.add_argument("--port", type=int, default=8089)
    p.add_argument("--layout", choices=sorted(LAYOUTS), default="us", help="layout configured on the computer")
    p.add_argument("action", choices=["type", "send", "stdin", "status", "enable", "disable"])
    p.add_argument("value", nargs="*", help="text for type, commands for send")
    a = p.parse_args()
    key = os.environ.get("MIFI_HID_KEY")
    if not key:
        f = pathlib.Path.home() / ".config/mifi-hid.key"
        if not f.exists(): p.error("set MIFI_HID_KEY or save the key in " + str(f))
        key = f.read_text()
    try:
        with MifiHid(a.host, key, a.port) as m:
            m.on_event = lambda e: print("EVENT", e, file=sys.stderr)
            if a.action == "type": m.type(" ".join(a.value), a.layout)
            elif a.action == "send": m.send(*a.value)
            elif a.action == "stdin":
                for line in sys.stdin: m.send(line.rstrip("\r\n"))
            elif a.action != "status": m.power(a.action == "enable")
            m.sync()
            if a.action in ("status", "enable", "disable"): print(*(k + "=" + v for k, v in m.status.items()))
    except (HidError, OSError) as e:
        sys.exit("mifi_hid: " + str(e))


if __name__ == "__main__":
    main()
