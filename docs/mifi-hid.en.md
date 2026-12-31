# MIFI-HID/1: USB keyboard and mouse over the network

[Português](mifi-hid.md)

Sends keyboard and mouse events over TCP to the modem, which plays them on the computer it is plugged into, as a USB keyboard and mouse.

## Using it

The computer detects the keyboard and mouse as soon as the modem starts. Control over the network is what starts off, with its port closed, until you create the key. Run this on the modem (over SSH, as `root`):

```
/etc/init.d/mifi-hid chave
```

It prints the key and starts the service. Both survive a restart and an update. On the computer that will send the events, save the key in `~/.config/mifi-hid.key` and use the client in this repository, which needs only Python 3:

```
ferramentas/mifi_hid.py type "Hello"
ferramentas/mifi_hid.py send "KEYTAP CTRL+S" "MOVE 100 0" "CLICK LEFT"
```

To close control over the network: `rm /etc/mifi/hid.key; /etc/init.d/mifi-hid stop`. To stop the keyboard and mouse from appearing at all, see [Turning it on and off](#turning-it-on-and-off).

**On a modem already installed**, copy the files without rebuilding the image:

```
cd codigo/pacote/mifi-uz801/raiz
tar c etc/init.d/mifi-hid usr/sbin/mifi-hid usr/libexec/mifi-hid-usb | ssh root@192.168.80.1 "tar x -o -C / && /etc/init.d/mifi-hid enable"
```

Installed this way, the keyboard and mouse only appear after an `ENABLE` (`ferramentas/mifi_hid.py enable`) and are gone after a restart: what creates them at startup is `usb-gadget`, with the change in `codigo/patches/0003-teclado-e-mouse-usb.patch`, which only comes in a rebuilt image.

## Connection

- **Address:** the modem's LAN address, port **8089** (`192.168.80.1:8089`). It is not open on the mobile network side.
- **Format:** UTF-8 text, one command per line, ended by `\n` (`\r\n` is accepted). Up to 1024 bytes per line. Command names are upper case; arguments may be in any case.
- **Order:** commands from one connection run in the order they arrive.

## Example

`C` is the client, `S` the modem.

```
S: MIFI-HID 1 5f0c6c0e5b7e4a0f9d1f0f3a2b8c7d6e
C: AUTH <64 hex digits>
S: OK
S: STATUS enabled=1 usb=ready switching=0
C: KEYTAP CTRL+T
C: MOVE 120 -40
C: CLICK LEFT
C: SYNC 1
S: SYNCED 1
```

## Signing in

The modem speaks first: `MIFI-HID <version> <nonce>`. A client that does not know the version must disconnect.

The first command must be `AUTH <proof>`, sent within 5 seconds, where

    proof = hex( HMAC-SHA256( key, nonce ) )

`key` and `nonce` are used exactly as text (ASCII), not decoded from hex. The key is the 32 characters in `/etc/mifi/hid.key` on the modem, without the line break. It never crosses the network, and each nonce works once.

- Right: `OK`, then one `STATUS` line.
- Wrong: `ERR 1 AUTH …`, and the connection closes.

Test value: key `00112233445566778899aabbccddeeff`, nonce `0123456789abcdef0123456789abcdef` gives
`fb924ec4f1682bb93149b17917eca2ae67346066c39ff2fac2b08d95084607df`.

## Commands

Events give **no answer when they work**, so they can be sent as fast as needed. Use `SYNC` to know when they are done.

| Command | What it does |
|---|---|
| `KEYDOWN <keys>` | Presses and holds. `<keys>` is one key or several joined by `+`: `CTRL+SHIFT+T` |
| `KEYUP <keys>` | Lets go of those keys |
| `KEYTAP <keys>` | Presses them together and lets go. Keys already held stay held |
| `MOVE <dx> <dy>` | Moves the pointer, relative, −32767 to 32767. Right and down are positive |
| `SCROLL <n>` | Turns the wheel, −1000 to 1000 steps. Positive is up |
| `MOUSEDOWN <button>` | Presses and holds `LEFT`, `RIGHT` or `MIDDLE` |
| `MOUSEUP <button>` | Lets go |
| `CLICK <button> [n]` | Clicks 1 to 10 times |
| `RELEASE` | Lets go of every key and button |
| `SYNC [text]` | Answers `SYNCED [text]` once all earlier events were handed to the USB port |
| `PING [text]` | Answers `PONG [text]` at once |
| `STATUS` | Answers with a `STATUS` line |
| `ENABLE` / `DISABLE` | Turns the USB keyboard and mouse on or off (see below) |
| `QUIT` | Closes the connection |

Up to 6 keys can be held at once, plus modifiers. Large moves are split into several USB reports, and `MOVE`s that are still waiting may be added together: the total is kept, the exact path is not.

## Messages from the modem

| Message | Meaning |
|---|---|
| `STATUS enabled=<0\|1> usb=<state> switching=<0\|1>` | An answer, and also sent whenever it changes. `usb` is `ready`, `asleep` or `disconnected`. Ignore fields you do not know. To be sure you have the answer to your own command, send `PING <text>` after it and wait for the `PONG` |
| `ERR <line> <CODE> <text>` | That line was refused; the first line sent is 1. Rely on the code, not on the text |
| `EVENT DROPPED` | The computer took no input for about 1.5 s (asleep, for example). Waiting events were thrown away and everything was released |
| `EVENT RELEASED` | The client went quiet while holding something, so it was released |

| Code | Meaning | Connection |
|---|---|---|
| `AUTH` | Not signed in, or wrong proof | closes |
| `TOOLONG` | Line over 1024 bytes | closes |
| `UNKNOWN` | No such command | stays |
| `ARG` | Wrong argument | stays |
| `TOOMANY` | More than 6 keys | stays |
| `OFF` | Keyboard and mouse are off or switching | stays |

## Rules a client must follow

1. **While holding a key or button, send something at least every 5 seconds** (`PING` will do). Otherwise the modem lets go and sends `EVENT RELEASED`. This stops a key from sticking when Wi-Fi drops.
2. With nothing held, a connection quiet for 2 minutes is closed.
3. **Read what the modem sends.** A client that never reads is disconnected.
4. Closing the connection, in any way, releases everything.
5. If the modem stops reading, wait. It slows the sender down through TCP when about 1000 events are queued.

Only one program should control at a time. All connections, including the panel's Controle page, share the same keyboard and mouse, so the last report wins, and any of them leaving releases everything. There are 6 connections at most, counting phones.

## Turning it on and off

The keyboard and mouse are **always present**: the modem creates them together with the USB port when it starts, and the computer detects them by itself, with or without an operating system, a network driver or a key. They only receive events from someone who signed in.

`DISABLE` removes both until an `ENABLE` or a modem restart. Each change reconnects the USB port, so a computer using the modem over the cable loses its network for a few seconds. The answer is a `STATUS` with `switching=1`; another follows when it ends.

The port also reconnects once, about 5 seconds after being plugged in, when the computer does not take the NCM network (Windows 10 and BIOS screens, for example) and the modem switches to RNDIS. The keyboard and mouse come right back.

Two options live in `/etc/config/usbgadget` and apply after a restart:

```
uci set usbgadget.hid=function
uci set usbgadget.hid.bios=1
uci commit usbgadget
```

**`enabled=0`** (in place of the `bios` line): the keyboard and mouse never appear at startup.

**`bios=1`**: UEFI may ignore the keyboard of a USB device that presents itself as composite (class `EF/02/01`), like this one. The option changes the class to `0`. It is not the default because Windows uses that class to recognise the network: with `bios=1`, internet over the cable may not work there. Wi-Fi is not affected.

## Keys

Names are **positions on a US keyboard**. The computer's own layout decides the character: on ABNT2, `SEMICOLON` types `ç`. To type text, the client maps characters to keys (`ferramentas/mifi_hid.py` does US and ABNT2).

- Letters and digits: `A`–`Z`, `0`–`9`
- Modifiers: `CTRL` `SHIFT` `ALT` `WIN` `RCTRL` `RSHIFT` `ALTGR` `RWIN`
- Editing: `ENTER` `ESC` `BACKSPACE` `TAB` `SPACE` `INSERT` `DELETE` `HOME` `END` `PAGEUP` `PAGEDOWN` `UP` `DOWN` `LEFT` `RIGHT`
- Symbols: `MINUS` `EQUAL` `LEFTBRACKET` `RIGHTBRACKET` `BACKSLASH` `SEMICOLON` `APOSTROPHE` `GRAVE` `COMMA` `DOT` `SLASH` `INTLBACKSLASH` `INTLRO`
- Others: `F1`–`F24` `CAPSLOCK` `NUMLOCK` `SCROLLLOCK` `PRINTSCREEN` `PAUSE` `MENU`
- Number pad: `KP0`–`KP9` `KPDOT` `KPCOMMA` `KPSLASH` `KPASTERISK` `KPMINUS` `KPPLUS` `KPENTER`
- Any other: `#` and two hex digits, the USB HID keyboard usage from `04` to `E7`. `#04` is `A`

## Security

- Whoever has the key can control the computer. Treat it like a password.
- The key is not sent, but **the events are not encrypted**: passwords typed this way can be read by someone able to capture traffic on the modem's network. Protection there is the Wi-Fi password. For an untrusted network, use an SSH tunnel to port 8089.
- To change the key, write 32 or more random characters to `/etc/mifi/hid.key`; it applies to the next sign-in. `/etc/init.d/mifi-hid chave` creates a new one if the file is gone.

## Not in version 1

Absolute pointer position, media keys, and reading the Caps Lock light.

## What has been tested

On one MSM8916 stick with an HMUF02-V05 board, running OpenWrt 25.12.7 with kernel 6.12.122, plugged into a Linux computer, including after the switch from NCM to RNDIS. Also on a virtual machine's BIOS screens, with no operating system: SeaBIOS with the default settings, and UEFI (EDK2) with `bios=1`. **Not tested on a UZ801 V3.0 or V2.1**, nor with Windows, macOS or a physical computer's BIOS. This project's image has the same kernel version, with USB HID support built in.
