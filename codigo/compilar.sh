#!/bin/bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Recompila as imagens da pasta firmware/ a partir do codigo-fonte.
# So quem quer mudar o sistema precisa disto; para instalar, use ../instalar.sh.
# Precisa de Linux, docker compose, git, uns 40 GB livres e internet.
# Uso: compilar.sh [--vpn] [pasta]   (--vpn: imagem com WireGuard e Tailscale)
set -euo pipefail

VPN=""; [ "${1:-}" != --vpn ] || { VPN=1; shift; }

AQUI=$(cd "$(dirname "$(readlink -f "$0")")" && pwd)
DEST=${1:-$AQUI/compilacao}
BASE=https://github.com/akbar-npj/msm8916-openwrt.git
COMMIT=cb78073afb4a6a06acb9e12b54d0e22cffa964c0

if [ ! -d "$DEST/.git" ]; then
	git clone "$BASE" "$DEST"
	git -C "$DEST" checkout -q "$COMMIT"
	git -C "$DEST" apply "$AQUI/patches/0001-uz801-v3.patch"
fi
# Servico desligado (LEDs antigos, Tailscale) segue desligado ao trocar de imagem.
# Teclado e mouse USB: entram na porta quando o modem inicia.
for AJUSTE in "$AQUI"/patches/0002-servicos-desligados.patch "$AQUI"/patches/0003-teclado-e-mouse-usb.patch; do
	git -C "$DEST" apply -R --check "$AJUSTE" 2>/dev/null || git -C "$DEST" apply "$AJUSTE"
done
rm -rf "${DEST:?}/packages/mifi-uz801"
cp -a "$AQUI/pacote/mifi-uz801" "$DEST/packages/"
PLACA=uz801
rm -rf "${DEST:?}/packages/mifi-vpn"
if [ -n "$VPN" ]; then
	PLACA=uz801-vpn
	cp -a "$AQUI/pacote/mifi-vpn" "$DEST/packages/"
	{ cat "$DEST/diffconfigs/uz801"; printf '\nCONFIG_PACKAGE_mifi-vpn=y\n'; } > "$DEST/diffconfigs/$PLACA"
fi

cd "$DEST"
./build.sh prepare

# Carregador: mesmas versoes usadas nas imagens publicadas.
fixa() {
	local d=openwrt/dl/msm8916-firmware/$1
	[ -d "$d/.git" ] || git clone "https://github.com/msm8916-mainline/$1.git" "$d"
	git -C "$d" checkout -q "$2"
}
mkdir -p openwrt/dl/msm8916-firmware
fixa lk2nd     de1b35f4bf19b2ea47339fa30e2fd54ca4d0cfca
fixa qhypstub  fca3c513b6fb5e5b8fabae21dac1f4a5c0b51bc6
fixa qtestsign 0eef3b552b1ada848f22bad38ab2e40407307c5b

./build.sh build "$PLACA"

# Recovery: usa o mesmo kernel. Vai sem o firmware de Wi-Fi da Qualcomm, entao atende so pelo USB.
mkdir -p msm89xx/recovery/blobs/uz801
./build-recovery.sh uz801
cp msm89xx/recovery/uz801.img openwrt/bin/targets/msm89xx/msm8916/recovery-uz801v3.img
echo
echo "Imagens em $DEST/openwrt/bin/targets/msm89xx/msm8916/"
if [ -n "$VPN" ]; then
	echo "Para instalar por aqui: copie o system.img e o manifest para firmware/vpn/ e rode $AQUI/somas.sh"
	echo "O resto e igual ao da imagem sem VPN."
else
	echo "Para instalar por aqui: copie para firmware/ com os mesmos nomes e rode $AQUI/somas.sh"
fi
