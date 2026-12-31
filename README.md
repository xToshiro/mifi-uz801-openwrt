# OpenWrt para o modem 4G USB UZ801 V3.0 e V2.1

**Português** | [English](README.en.md)

Troca o Android do modem 4G USB chinês, aquele em formato de pen drive, por um OpenWrt enxuto, com painel próprio em português, gráficos e LEDs funcionando. Baixe o repositório e rode um script: ele faz o backup do seu modem, grava o sistema novo e mantém o IMEI e a calibração que já são dele.

![Visão geral do painel](docs/imagens/tela-visao-geral.jpg)

## Qual modem serve

**Abra a capa e confira o texto da placa antes de gravar.** Modems iguais por fora podem ter placas diferentes por dentro, e a imagem errada pode deixar o modem sem ligar.

| Texto na placa | Cor | Situação |
|---|---|---|
| `FY_UZ801_V3.0` | azul | pronta para usar |
| `FY_UZ801_V2.1` | verde | pronta para usar, com menos bandas de 4G |
| outro | | não serve |

A imagem e o instalador são os mesmos para as duas. O texto fica ao lado do botão Reset:

| V3.0 | V2.1 |
|---|---|
| ![Texto FY_UZ801_V3.0 ao lado do botão Reset](docs/imagens/placa-nome.jpg) | ![Texto FY_UZ801_V2.1 ao lado do botão Reset](docs/imagens/placa-v21-nome.jpg) |

A cor da capa não diz qual é a placa. A V3.0 já apareceu nestas duas, e a V2.1 em uma igual à preta:

| Capa preta | Capa branca |
|---|---|
| ![Modem com a capa preta](docs/imagens/capa-preta.jpg) | ![Modem com a capa branca](docs/imagens/capa-branca.jpg) |

As placas por dentro (a V2.1 está sem as blindagens):

| | Frente | Verso |
|---|---|---|
| V3.0 | ![Frente da placa V3.0, com o suporte do chip](docs/imagens/placa-frente.jpg) | ![Verso da placa V3.0, com a blindagem](docs/imagens/placa-verso.jpg) |
| V2.1 | ![Frente da placa V2.1, com o suporte do chip](docs/imagens/placa-v21-frente.jpg) | ![Verso da placa V2.1](docs/imagens/placa-v21-verso.jpg) |

O script confere o chip, a trava de segurança, o tamanho da memória e as partições, e pede que você digite o texto da placa. Se algo não bater, ele para antes de gravar.

## Instalar

Você precisa de um Linux de 64 bits com Python 3.10 ou mais novo, da biblioteca `libusb`, de 9 GB livres e de um cabo USB de dados. Tudo o que o instalador usa já está no repositório.

```bash
git clone https://github.com/xToshiro/mifi-uz801-openwrt.git
cd mifi-uz801-openwrt
./instalar.sh
```

Conecte o modem em uma porta USB e espere uns 2 minutos até o Android ligar. O script:

1. confere o computador e os arquivos;
2. coloca o modem em modo de gravação (EDL) e confere o chip, a memória e as partições;
3. copia a memória inteira duas vezes e compara as cópias;
4. guarda à parte o rádio, onde ficam o IMEI e a calibração;
5. pede o texto impresso na placa e depois um `sim`;
6. grava o OpenWrt, devolve o rádio do próprio modem e lê tudo de volta para conferir;
7. reinicia e pede a senha do painel e a do Wi-Fi.

O painel fica em <http://192.168.80.1>, usuário `root`. O Wi-Fi nasce ligado com o nome `OpenWrt`.

**Crie as senhas logo.** Até lá, o painel e o Wi-Fi ficam abertos para quem estiver por perto. Se você pular essa parte no script, faça no painel: a senha dele em Sistema > Administração e a do Wi-Fi em Rede > Wi-Fi.

**Guarde a pasta `backups/` em outro lugar e não publique.** Ela contém o IMEI do seu modem e é o único caminho de volta ao Android.

### Outras opções

| Comando | O que faz |
|---|---|
| `./instalar.sh --verificar` | confere os arquivos e o ambiente, sem usar o modem |
| `./instalar.sh --backup` | só faz o backup |
| `./instalar.sh --atualizar` | grava a versão desta pasta e mantém as configurações |
| `./instalar.sh --voltar-android` | devolve o sistema original a partir do backup |
| `--vpn`, junto da instalação ou do `--atualizar` | usa a imagem [com WireGuard e Tailscale](#com-wireguard-e-tailscale) |

Até 28/12/2026, o `--atualizar` podia religar os serviços antigos de LED, que disputam os LEDs com os deste projeto. As imagens atuais não fazem mais isso, mas não desligam o que já foi religado. Se for o seu caso, desative uma vez `modem-led-monitor` e `wifi-led-monitor` em Sistema > Inicialização e reinicie o modem.

### Se parar no meio

Rode `./instalar.sh` de novo. Ele acha o backup daquele modem e continua. O modo EDL fica no chip, então o modem continua acessível pelo cabo mesmo sem sistema. Se ele não responder, desconecte e conecte de novo.

Se o OpenWrt já foi gravado mas não abre, o modem para em fastboot sozinho depois de três partidas que não terminam. Rode `sudo fastboot oem edl` e depois o `./instalar.sh`. O `fastboot` vem do pacote de mesmo nome da sua distribuição. Esse caminho ainda não foi testado em um modem real.

### Registros

A tela mostra cada etapa com a hora e, nas demoradas, a porcentagem e o tempo que falta. O script também guarda tudo em `trabalho/registros/`, uma pasta por execução:

- `instalador.log`: o resumo, com a duração de cada etapa e o motivo de uma parada. Não leva senha nem IMEI, então é o arquivo certo para pedir ajuda.
- os outros arquivos: a saída completa do programa de gravação. Podem ter o número de série do chip; olhe antes de publicar.

## Com WireGuard e Tailscale

O repositório traz duas imagens. A normal vem sem VPN. A outra é a mesma, com o [WireGuard](https://www.wireguard.com) e o [Tailscale](https://tailscale.com) já instalados. Para usar essa, acrescente `--vpn`:

| Situação | Comando |
|---|---|
| Modem ainda com Android | `./instalar.sh --vpn` |
| Modem já com o OpenWrt deste projeto | `./instalar.sh --atualizar --vpn` |

O segundo comando mantém as configurações. Use sempre o `--vpn` ao atualizar: sem ele entra a imagem normal, e as VPNs somem.

- **WireGuard:** em Rede > Interfaces, clique em "Adicionar nova interface..." e escolha o protocolo WireGuard VPN. Ponha a interface em uma zona do firewall.
- **Tailscale:** vem desligado. Em Sistema > Inicialização, na linha `tailscale`, ative e depois clique em Iniciar. A conta entra em Serviços > Tailscale, na aba "Account Settings". Essa página está em inglês.

Com o Tailscale conectado, os aparelhos da sua conta alcançam o painel do modem. Crie a senha do painel antes.

Ligado e ainda sem conta, o Tailscale ocupou uns 35 MB de memória. Desligado, não usa nada.

## O que vem

- OpenWrt 25.12.7, kernel 6.12, sem serviços extras. Dá para instalar pacotes depois.
- Painel claro e escuro, no computador e no celular.
- Gráficos de temperatura, processador, tráfego, Wi-Fi e sinal da operadora.
- Registro de sinal e temperatura a cada 2 minutos, para baixar em CSV. Ocupa até 8 MB e não se perde ao desligar.
- LEDs com aviso de Wi-Fi, 4G e temperatura, com as cores em sequência enquanto o modem liga.
- APNs da Vivo, Claro e TIM.
- Sistema de recuperação separado, para quando o principal não abre.

| | |
|---|---|
| ![Login](docs/imagens/tela-login.jpg) | ![Sobre](docs/imagens/tela-sobre.jpg) |
| ![Tema claro](docs/imagens/tela-visao-geral-clara.jpg) | ![Visão geral no celular](docs/imagens/tela-celular.jpg) |

As telas usam dados inventados.

## Celular como teclado e mouse

Conecte o celular ao Wi-Fi do modem, abra o painel e escolha **Controle** no menu. O celular vira a área de toque e o teclado do computador onde o modem está ligado, sem instalar nada em nenhum dos dois.

| | |
|---|---|
| ![Área de toque](docs/imagens/tela-controle.jpg) | ![Teclado](docs/imagens/tela-controle-teclado.jpg) |

- O computador reconhece o teclado e o mouse sozinho quando o modem inicia. Dá para desligar em Ajustes, até o modem reiniciar. Para telas de BIOS UEFI, veja [a opção `bios`](docs/mifi-hid.md#ligar-e-desligar).
- Em Ajustes, escolha o layout configurado no computador: inglês ou ABNT2. Acentos só funcionam no ABNT2.
- Quem tem a senha do painel controla o computador. Sem senha no painel, a página não funciona.
- Abra o painel por `http://`; por `https://` a página avisa e não conecta.
- A porta 8088 só abre depois que alguém entra no painel e abre a página, e fecha quando o modem reinicia.

Testado com um celular real em um modem com a placa HMUF02-V05, ligado a um computador Linux. Não foi testado no UZ801 V3.0 nem no V2.1, nem com Windows ou macOS.

## Teclado e mouse pela rede

O mesmo serviço também atende programas, por TCP. Vem desligado, com a porta fechada. O protocolo, o cliente em Python e o que foi testado estão em [docs/mifi-hid.md](docs/mifi-hid.md).

## LEDs

| LED | Lugar | Significado |
|---|---|---|
| Azul, piscada a cada 5 segundos | ícone de Wi-Fi | Wi-Fi ligado |
| Verde, piscada a cada 5 segundos | ícone de sinal | 4G conectado |
| Verde, piscando rápido | ícone de sinal | procurando a operadora |
| Vermelho, piscada a cada 5 segundos | ícone de sinal | sem chip ou falha no 4G |
| Vermelho, piscando rápido | ícone de sinal | 75 °C ou mais |
| As três cores em sequência | os dois | ligando |

## Botão Reset

Com o modem ligado, segure por uns 8 segundos e solte: isso **apaga as configurações e as senhas**, e ele volta como recém-instalado em cerca de 1 minuto. Serve para quem esqueceu a senha. Um toque curto não faz nada.

## Velocidade e temperatura

Medidas feitas em um modem de cada placa, conectado a um notebook:

| Medida | V3.0 | V2.1 |
|---|---|---|
| 4G da Claro, pelo cabo USB | 16 Mbit/s para baixar, 11 a 15 para enviar | 17 Mbit/s para baixar, 14 para enviar |
| Cabo USB, sem 4G | 78 Mbit/s | não medido |
| Wi-Fi, perto de vários roteadores | 5 a 17 Mbit/s | 12 a 45 Mbit/s |
| Temperatura em uso leve | 48 a 55 °C | 41 a 48 °C |
| Temperatura usando o 4G no máximo | até 60 °C, em 1 minuto | até 53 °C, em 20 segundos |
| Temperatura com os 4 núcleos ocupados, por 10 minutos | 73 a 75 °C, estável | não medido |

O chip é limitado a 800 MHz para esquentar menos, e o sistema reduz mais quando ele chega a 75 °C. O Wi-Fi é só de 2,4 GHz e rende menos em lugar com muitas redes.

## O que já foi testado

| Item | V3.0 | V2.1 |
|---|---|---|
| OpenWrt: USB, Wi-Fi, LEDs, painel | funciona | funciona |
| Backup, gravação e IMEI mantido | funciona | funciona |
| Internet com chip da Claro no 4G | funciona | funciona |
| Botão Reset | funciona | funciona |
| `instalar.sh`, do Android até o OpenWrt com senhas | funciona, em 18 minutos | funciona, em 18 minutos |
| Volta ao Android (`--voltar-android`) | funciona, em 18 minutos | funciona, em 18 minutos |
| Atualizar mantendo as configurações, pelo OpenWrt | funciona | funciona |
| Sistema de recuperação | abre | abre |
| `instalar.sh`, com quedas no meio da gravação e outras falhas | só em modem simulado, 16 casos | só em modem simulado |
| Imagem com VPN: `--atualizar --vpn`, mantendo as configurações | não testada | funciona |
| Imagem com VPN: `--vpn` a partir do Android | só em modem simulado | só em modem simulado |
| WireGuard: túnel com um notebook, pelo cabo USB | não testado | funciona, a uns 95 Mbit/s |
| Tailscale: iniciar, abrir a página e continuar ligado ou desligado depois de reiniciar e atualizar | não testado | funciona |
| Tailscale com uma conta, e VPN pelo 4G | não testado | não testado |

"Funciona" quer dizer testado em um modem real de cada placa. O pedido que o instalador usa para ligar a depuração USB do Android funcionou na V2.1, enviado à parte.

## Bandas

Informadas pelo próprio modem. O firmware do rádio é o original de cada um.

| | V3.0 | V2.1 |
|---|---|---|
| 4G (LTE) | 1, 3, 5, 7, 8, 20, 38, 40, 41 | 1, 3, 5, 40 |
| 3G | 1, 8 | 1 |

Nenhuma das duas tem a banda 28 (700 MHz). Onde a operadora só usa bandas que faltam, o modem cai para 3G ou fica sem sinal.

O painel mostra "uz801 v3.0" como modelo nas duas placas.

Você grava por sua conta e risco. O projeto não tem garantia.

## Segurança

- Não há senha de fábrica, nem no painel nem no Wi-Fi: crie as duas logo no primeiro acesso.
- O modo de recuperação não pede senha. Quem tiver o modem na mão e um cabo consegue entrar nele.
- A atualização da chave de pacotes é manual: rode `apk-key-refresh` no modem se a instalação de pacotes reclamar da assinatura.

## Pastas

| Pasta | Conteúdo |
|---|---|
| `firmware/` | imagens prontas e o gravador; em `vpn/`, o sistema com WireGuard e Tailscale |
| `ferramentas/` | programa de gravação e bibliotecas, sem precisar instalar |
| `codigo/` | painel, serviços, alterações no projeto base e script para recompilar |
| `testes/` | modem simulado usado para testar o instalador |
| `docs/` | imagens, [detalhes da placa](docs/hardware.md) e [teclado e mouse pela rede](docs/mifi-hid.md) |
| `LICENSES/` | licenças de terceiros |

Para recompilar: `./codigo/compilar.sh`, ou `./codigo/compilar.sh --vpn` (usa docker e, só neste caso, internet).

## Créditos e licenças

Criado por **Jairo Ivo - [xToshiro](https://github.com/xToshiro)**. O código próprio usa a [GPL-3.0](LICENSE).

O projeto depende do trabalho de [OpenWrt](https://openwrt.org), [msm8916-openwrt](https://github.com/akbar-npj/msm8916-openwrt), [LuCI](https://github.com/openwrt/luci), [msm8916-mainline](https://github.com/msm8916-mainline) e [edl](https://github.com/bkerler/edl). Cada parte mantém a própria licença: veja [LICENSES/README.md](LICENSES/README.md).

Este projeto não tem ligação com a Qualcomm nem com o fabricante do modem.
