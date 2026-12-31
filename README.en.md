# OpenWrt for the UZ801 V3.0 and V2.1 4G USB modem

[Português](README.md) | **English**

Replaces the Android system on this Chinese 4G USB stick with a lean OpenWrt, including its own web panel, charts and working LEDs. Download the repository and run one script: it backs up your modem, writes the new system and keeps the IMEI and calibration that already belong to it.

**The installer and the custom parts of the panel are in Brazilian Portuguese.** See [what the installer asks](#what-the-installer-asks) below. The standard OpenWrt pages can be switched to English under Sistema > Sistema > Idioma e estilo.

![Panel overview](docs/imagens/tela-visao-geral.jpg)

## Which modem works

**Take the cover off and check the text on the board before flashing.** Sticks that look the same on the outside may have different boards inside, and the wrong image can leave the modem unable to start.

| Text on the board | Color | Status |
|---|---|---|
| `FY_UZ801_V3.0` | blue | ready to use |
| `FY_UZ801_V2.1` | green | ready to use, with fewer 4G bands |
| anything else | | not supported |

Both use the same image and the same installer. The text is next to the Reset button:

| V3.0 | V2.1 |
|---|---|
| ![FY_UZ801_V3.0 text next to the Reset button](docs/imagens/placa-nome.jpg) | ![FY_UZ801_V2.1 text next to the Reset button](docs/imagens/placa-v21-nome.jpg) |

The case color does not tell you which board is inside. V3.0 has been seen in these two, and V2.1 in one that looks like the black one:

| Black case | White case |
|---|---|
| ![Stick with the black case](docs/imagens/capa-preta.jpg) | ![Stick with the white case](docs/imagens/capa-branca.jpg) |

The boards inside (the V2.1 is shown without its shields):

| | Front | Back |
|---|---|---|
| V3.0 | ![Front of the V3.0 board, with the SIM holder](docs/imagens/placa-frente.jpg) | ![Back of the V3.0 board, with the shield](docs/imagens/placa-verso.jpg) |
| V2.1 | ![Front of the V2.1 board, with the SIM holder](docs/imagens/placa-v21-frente.jpg) | ![Back of the V2.1 board](docs/imagens/placa-v21-verso.jpg) |

The script checks the chip, the security lock, the memory size and the partitions, and asks you to type the text printed on the board. If something does not match, it stops before writing.

## Install

You need 64-bit Linux with Python 3.10 or newer, the `libusb` library, 9 GB of free space and a USB data cable. Everything else the installer uses is already in the repository.

```bash
git clone https://github.com/xToshiro/mifi-uz801-openwrt.git
cd mifi-uz801-openwrt
./instalar.sh
```

Plug the modem into a USB port and wait about 2 minutes for Android to start. The script:

1. checks the computer and the files;
2. puts the modem in flashing mode (EDL) and checks the chip, the memory and the partitions;
3. copies the whole memory twice and compares the copies;
4. saves the radio data separately, which holds the IMEI and the calibration;
5. asks for the text printed on the board and then for `sim` (Portuguese for "yes");
6. writes OpenWrt, puts back the modem's own radio data and reads everything again to verify it;
7. reboots and asks for a panel password and a Wi-Fi password.

The panel is at <http://192.168.80.1>, user `root`. Wi-Fi starts turned on with the name `OpenWrt`.

**Create the passwords right away.** Until then, the panel and the Wi-Fi are open to anyone nearby. If you skip that step in the script, do it in the panel: its password under Sistema > Administração and the Wi-Fi one under Rede > Wi-Fi.

**Keep a copy of the `backups/` folder somewhere else and do not publish it.** It contains your modem's IMEI and is the only way back to Android.

### What the installer asks

| On screen | Meaning | What to type |
|---|---|---|
| `Digite o texto da placa exatamente como está` | type the board text exactly as printed | the text on **your** board; if it is not `FY_UZ801_V3.0` or `FY_UZ801_V2.1`, stop |
| `Digite sim para continuar` | type "sim" to continue | `sim` |
| `Senha do painel (mínimo 8)` | panel password, 8 to 63 characters, no accents | your password, or Enter to do it later in the panel |
| `Senha do Wi-Fi (mínimo 8)` | Wi-Fi password, same rules | your password, or Enter to skip |
| `Repita` | repeat the password | the same password |
| `Nome da rede Wi-Fi [UZ801]` | Wi-Fi network name | a name, or Enter for `UZ801` |

### Other options

| Command | What it does |
|---|---|
| `./instalar.sh --verificar` | checks the files and the environment, without using the modem |
| `./instalar.sh --backup` | only makes the backup |
| `./instalar.sh --atualizar` | writes the version in this folder and keeps your settings |
| `./instalar.sh --voltar-android` | restores the original system from the backup |
| `--vpn`, along with the installation or `--atualizar` | uses the image [with WireGuard and Tailscale](#with-wireguard-and-tailscale) |

Until 2026-12-28, `--atualizar` could turn the old LED services back on, and they compete with this project's own LED service. The current images no longer do that, but they don't turn off what was already back on. If that is your case, disable `modem-led-monitor` and `wifi-led-monitor` once under Sistema > Inicialização (startup) and restart the modem.

### If it stops halfway

Run `./instalar.sh` again. It finds that modem's backup and continues. EDL mode lives in the chip itself, so the modem can still be reached over the cable even without a system. If it does not respond, unplug it and plug it back in.

If OpenWrt was already written but does not start, the modem stops in fastboot by itself after three boots that do not finish. Run `sudo fastboot oem edl` and then `./instalar.sh`. `fastboot` comes from the package of the same name in your distribution. This path has not been tested on a real modem yet.

### Logs

The screen shows each step with the time and, for the slow ones, the percentage and the time left. The script also saves everything in `trabalho/registros/`, one folder per run:

- `instalador.log`: the summary, with how long each step took and why it stopped. It holds no passwords or IMEI, so it is the right file to share when asking for help.
- the other files: the full output of the flashing program. They may contain the chip's serial number; check them before publishing.

## With WireGuard and Tailscale

The repository has two images. The standard one has no VPN. The other is the same image with [WireGuard](https://www.wireguard.com) and [Tailscale](https://tailscale.com) already installed. To use that one, add `--vpn`:

| Situation | Command |
|---|---|
| Modem still on Android | `./instalar.sh --vpn` |
| Modem already on this project's OpenWrt | `./instalar.sh --atualizar --vpn` |

The second command keeps your settings. Always use `--vpn` when updating: without it the standard image is written and the VPNs are gone.

- **WireGuard:** under Rede > Interfaces, click "Adicionar nova interface..." (add new interface) and choose the WireGuard VPN protocol. Put the interface in a firewall zone.
- **Tailscale:** starts turned off. Under Sistema > Inicialização (startup), on the `tailscale` line, enable it and then click Iniciar (start). Log in under Serviços > Tailscale, on the "Account Settings" tab.

Once Tailscale is connected, the devices in your account can reach the modem's panel. Create the panel password first.

Turned on and not logged in, Tailscale used about 35 MB of memory. Turned off, it uses nothing.

## What you get

- OpenWrt 25.12.7, kernel 6.12, with no extra services. You can install packages later.
- Light and dark panel, on desktop and mobile.
- Charts for temperature, CPU, traffic, Wi-Fi and carrier signal.
- Signal and temperature log every 2 minutes, downloadable as CSV. It uses up to 8 MB and survives power-off.
- LEDs that show Wi-Fi, 4G and temperature, with the colors in sequence while the modem starts.
- APNs for the Brazilian carriers Vivo, Claro and TIM.
- A separate recovery system, for when the main one does not start.

| | |
|---|---|
| ![Login](docs/imagens/tela-login.jpg) | ![About](docs/imagens/tela-sobre.jpg) |
| ![Light theme](docs/imagens/tela-visao-geral-clara.jpg) | ![Overview on a phone](docs/imagens/tela-celular.jpg) |

The screenshots use made-up data.

## Phone as a keyboard and mouse

Connect the phone to the modem's Wi-Fi, open the panel and choose **Controle** (control) in the menu. The phone becomes the touchpad and keyboard of the computer the modem is plugged into, with nothing to install on either one. The page is in Portuguese.

| | |
|---|---|
| ![Touchpad](docs/imagens/tela-controle.jpg) | ![Keyboard](docs/imagens/tela-controle-teclado.jpg) |

- The computer detects the keyboard and mouse by itself when the modem starts. They can be turned off under Ajustes (settings) until the modem restarts. For UEFI BIOS screens, see [the `bios` option](docs/mifi-hid.en.md#turning-it-on-and-off).
- Under Ajustes (settings), choose the layout configured on the computer: US English or Brazilian ABNT2. Accents only work on ABNT2.
- Whoever has the panel password controls the computer. Without a panel password, the page does not work.
- Open the panel with `http://`; with `https://` the page says so and does not connect.
- Port 8088 only opens after someone signs in to the panel and opens the page, and closes when the modem restarts.

Tested with a real phone on a modem with an HMUF02-V05 board, plugged into a Linux computer. Not tested on a UZ801 V3.0 or V2.1, nor with Windows or macOS.

## Keyboard and mouse over the network

The same service also takes commands from programs, over TCP. It starts off, with its port closed. The protocol, the Python client and what has been tested are in [docs/mifi-hid.en.md](docs/mifi-hid.en.md).

## LEDs

| LED | Place | Meaning |
|---|---|---|
| Blue, one blink every 5 seconds | Wi-Fi icon | Wi-Fi is on |
| Green, one blink every 5 seconds | signal icon | 4G connected |
| Green, blinking fast | signal icon | looking for the carrier |
| Red, one blink every 5 seconds | signal icon | no SIM card or 4G failure |
| Red, blinking fast | signal icon | 75 °C or more |
| All three colors in sequence | both | starting |

## Reset button

With the modem on, hold it for about 8 seconds and let go: this **erases the settings and the passwords**, and the modem comes back as newly installed in about 1 minute. It is meant for when you forget the password. A short press does nothing.

## Speed and temperature

Measured on one modem of each board, plugged into a laptop:

| Measurement | V3.0 | V2.1 |
|---|---|---|
| Claro 4G, over the USB port | 16 Mbit/s down, 11 to 15 up | 17 Mbit/s down, 14 up |
| USB port, without 4G | 78 Mbit/s | not measured |
| Wi-Fi, close to several routers | 5 to 17 Mbit/s | 12 to 45 Mbit/s |
| Temperature in light use | 48 to 55 °C | 41 to 48 °C |
| Temperature with 4G at full speed | up to 60 °C, for 1 minute | up to 53 °C, for 20 seconds |
| Temperature with all 4 cores busy for 10 minutes | 73 to 75 °C, stable | not measured |

The chip is limited to 800 MHz to run cooler, and the system slows it down further when it reaches 75 °C. Wi-Fi is 2.4 GHz only and is slower in places with many networks.

## What has been tested

| Item | V3.0 | V2.1 |
|---|---|---|
| OpenWrt: USB, Wi-Fi, LEDs, panel | works | works |
| Backup, flashing and IMEI kept | works | works |
| Internet with a Claro SIM on 4G | works | works |
| Reset button | works | works |
| `instalar.sh`, from Android to OpenWrt with passwords | works, in 18 minutes | works, in 18 minutes |
| Going back to Android (`--voltar-android`) | works, in 18 minutes | works, in 18 minutes |
| Updating while keeping the settings, from OpenWrt | works | works |
| Recovery system | starts | starts |
| `instalar.sh`, with interrupted flashing and other failures | simulated modem only, 16 cases | simulated modem only |
| VPN image: `--atualizar --vpn`, keeping the settings | not tested | works |
| VPN image: `--vpn` starting from Android | simulated modem only | simulated modem only |
| WireGuard: tunnel to a laptop, over the USB port | not tested | works, at about 95 Mbit/s |
| Tailscale: starting, opening its page and staying on or off after a restart and an update | not tested | works |
| Tailscale with an account, and VPN over 4G | not tested | not tested |

"Works" means tested on one real modem of each board. The request the installer uses to turn on Android USB debugging worked on the V2.1, sent separately.

## Bands

As reported by the modem itself. Each one keeps its original radio firmware.

| | V3.0 | V2.1 |
|---|---|---|
| 4G (LTE) | 1, 3, 5, 7, 8, 20, 38, 40, 41 | 1, 3, 5, 40 |
| 3G | 1, 8 | 1 |

Neither has band 28 (700 MHz). Where the carrier only uses missing bands, the modem falls back to 3G or has no signal.

The panel shows "uz801 v3.0" as the model on both boards.

You flash it at your own risk. The project comes with no warranty.

## Security

- There is no factory password, on the panel or the Wi-Fi: create both on first access.
- Recovery mode does not ask for a password. Anyone holding the modem and a cable can get into it.
- The package key is updated manually: run `apk-key-refresh` on the modem if package installation complains about the signature.

## Folders

| Folder | Contents |
|---|---|
| `firmware/` | ready-made images and the flasher; `vpn/` holds the system with WireGuard and Tailscale |
| `ferramentas/` | flashing program and libraries, nothing to install |
| `codigo/` | panel, services, changes to the base project and the rebuild script |
| `testes/` | simulated modem used to test the installer |
| `docs/` | images, [board details](docs/hardware.md) (in Portuguese) and [keyboard and mouse over the network](docs/mifi-hid.en.md) |
| `LICENSES/` | third-party licenses |

To rebuild: `./codigo/compilar.sh`, or `./codigo/compilar.sh --vpn` (uses docker and, only in this case, the internet).

## Credits and licenses

Created by **Jairo Ivo - [xToshiro](https://github.com/xToshiro)**. The project's own code uses the [GPL-3.0](LICENSE).

It relies on the work of [OpenWrt](https://openwrt.org), [msm8916-openwrt](https://github.com/akbar-npj/msm8916-openwrt), [LuCI](https://github.com/openwrt/luci), [msm8916-mainline](https://github.com/msm8916-mainline) and [edl](https://github.com/bkerler/edl). Each part keeps its own license: see [LICENSES/README.md](LICENSES/README.md).

This project is not affiliated with Qualcomm or with the modem's manufacturer.
