# MIFI-HID/1: teclado e mouse USB pela rede

[English](mifi-hid.en.md)

Leva eventos de teclado e mouse por TCP até o modem, que os repete no computador onde está ligado, como um teclado e um mouse USB.

## Como usar

O computador reconhece o teclado e o mouse assim que o modem inicia. O controle pela rede é que vem desligado, com a porta fechada, até você criar a chave. No modem (por SSH, como `root`):

```
/etc/init.d/mifi-hid chave
```

O comando mostra a chave e liga o serviço. Os dois continuam depois de reiniciar e de atualizar. No computador que vai enviar os eventos, salve a chave em `~/.config/mifi-hid.key` e use o cliente deste repositório, que só precisa do Python 3:

```
ferramentas/mifi_hid.py --layout abnt2 type "Olá"
ferramentas/mifi_hid.py send "KEYTAP CTRL+S" "MOVE 100 0" "CLICK LEFT"
```

Para fechar o controle pela rede: `rm /etc/mifi/hid.key; /etc/init.d/mifi-hid stop`. Para o teclado e o mouse não aparecerem mais, veja [Ligar e desligar](#ligar-e-desligar).

**Em um modem já instalado**, copie os arquivos sem recompilar a imagem:

```
cd codigo/pacote/mifi-uz801/raiz
tar c etc/init.d/mifi-hid usr/sbin/mifi-hid usr/libexec/mifi-hid-usb | ssh root@192.168.80.1 "tar x -o -C / && /etc/init.d/mifi-hid enable"
```

Assim o teclado e o mouse só aparecem depois de um `ENABLE` (`ferramentas/mifi_hid.py enable`), e somem ao reiniciar: quem os cria na partida é o `usb-gadget`, com a mudança de `codigo/patches/0003-teclado-e-mouse-usb.patch`, que só vem na imagem recompilada.

## Conexão

- **Endereço:** o do modem na rede local, porta **8089** (`192.168.80.1:8089`). Não fica aberta do lado da operadora.
- **Formato:** texto UTF-8, um comando por linha, terminada em `\n` (`\r\n` também serve). Até 1024 bytes por linha. Os comandos vão em maiúsculas; os argumentos, como quiser.
- **Ordem:** os comandos de uma conexão são feitos na ordem em que chegam.

## Exemplo

`C` é o cliente, `S` o modem.

```
S: MIFI-HID 1 5f0c6c0e5b7e4a0f9d1f0f3a2b8c7d6e
C: AUTH <64 digitos hexadecimais>
S: OK
S: STATUS enabled=1 usb=ready switching=0
C: KEYTAP CTRL+T
C: MOVE 120 -40
C: CLICK LEFT
C: SYNC 1
S: SYNCED 1
```

## Entrada

O modem fala primeiro: `MIFI-HID <versão> <nonce>`. O cliente que não conhece a versão deve desligar.

O primeiro comando tem de ser `AUTH <prova>`, em até 5 segundos, sendo

    prova = hex( HMAC-SHA256( chave, nonce ) )

`chave` e `nonce` entram como texto (ASCII), do jeito que estão, sem converter do hexadecimal. A chave são os 32 caracteres de `/etc/mifi/hid.key`, sem a quebra de linha. Ela nunca passa pela rede, e cada nonce vale uma vez.

- Certa: `OK` e uma linha `STATUS`.
- Errada: `ERR 1 AUTH …`, e a conexão fecha.

Para conferir: chave `00112233445566778899aabbccddeeff` e nonce `0123456789abcdef0123456789abcdef` dão
`fb924ec4f1682bb93149b17917eca2ae67346066c39ff2fac2b08d95084607df`.

## Comandos

Os eventos **não têm resposta quando dão certo**, para poder ir um atrás do outro. Use `SYNC` para saber quando terminaram.

| Comando | O que faz |
|---|---|
| `KEYDOWN <teclas>` | Aperta e segura. `<teclas>` é uma tecla ou várias com `+`: `CTRL+SHIFT+T` |
| `KEYUP <teclas>` | Solta essas teclas |
| `KEYTAP <teclas>` | Aperta juntas e solta. O que já estava seguro continua seguro |
| `MOVE <dx> <dy>` | Move o ponteiro, relativo, de −32767 a 32767. Positivo é direita e para baixo |
| `SCROLL <n>` | Gira a roda, de −1000 a 1000 passos. Positivo é para cima |
| `MOUSEDOWN <botão>` | Aperta e segura `LEFT`, `RIGHT` ou `MIDDLE` |
| `MOUSEUP <botão>` | Solta |
| `CLICK <botão> [n]` | Clica de 1 a 10 vezes |
| `RELEASE` | Solta todas as teclas e botões |
| `SYNC [texto]` | Responde `SYNCED [texto]` quando tudo o que veio antes foi entregue à porta USB |
| `PING [texto]` | Responde `PONG [texto]` na hora |
| `STATUS` | Responde com uma linha `STATUS` |
| `ENABLE` / `DISABLE` | Liga ou desliga o teclado e o mouse USB (veja abaixo) |
| `QUIT` | Fecha a conexão |

Dá para segurar até 6 teclas ao mesmo tempo, fora os modificadores. Movimentos grandes viram vários relatórios USB, e `MOVE`s ainda na fila podem ser somados: o total se mantém, o caminho exato não.

## Mensagens do modem

| Mensagem | Significado |
|---|---|
| `STATUS enabled=<0\|1> usb=<estado> switching=<0\|1>` | Resposta, e também enviada quando algo muda. `usb` é `ready` (pronto), `asleep` (dormindo) ou `disconnected` (desligado). Ignore campos que não conhecer. Para ter certeza de que a resposta é a sua, mande `PING <texto>` em seguida e espere o `PONG` |
| `ERR <linha> <CÓDIGO> <texto>` | Essa linha foi recusada; a primeira enviada é a 1. Confie no código, não no texto |
| `EVENT DROPPED` | O computador ficou cerca de 1,5 s sem aceitar nada (dormindo, por exemplo). O que esperava foi descartado e tudo foi solto |
| `EVENT RELEASED` | O cliente ficou quieto segurando algo, e tudo foi solto |

| Código | Significado | Conexão |
|---|---|---|
| `AUTH` | Sem entrada, ou prova errada | fecha |
| `TOOLONG` | Linha com mais de 1024 bytes | fecha |
| `UNKNOWN` | Comando não existe | continua |
| `ARG` | Argumento errado | continua |
| `TOOMANY` | Mais de 6 teclas | continua |
| `OFF` | Teclado e mouse desligados ou mudando | continua |

## Regras para o cliente

1. **Enquanto segurar uma tecla ou botão, envie algo pelo menos a cada 5 segundos** (`PING` serve). Senão o modem solta tudo e envia `EVENT RELEASED`. Assim nenhuma tecla fica presa se o Wi-Fi cair.
2. Sem nada seguro, a conexão quieta por 2 minutos é fechada.
3. **Leia o que o modem envia.** O cliente que nunca lê é desligado.
4. Fechar a conexão, de qualquer jeito, solta tudo.
5. Se o modem parar de ler, espere. Com cerca de 1000 eventos na fila, ele segura quem envia pelo próprio TCP.

Só um programa deve controlar por vez. Todas as conexões, incluindo a página Controle do painel, usam o mesmo teclado e mouse: vale o último relatório, e a saída de qualquer uma solta tudo. São no máximo 6 conexões, contando os celulares.

## Ligar e desligar

O teclado e o mouse estão **sempre presentes**: o modem os cria junto com a porta USB, ao iniciar, e o computador os reconhece sozinho, com ou sem sistema operacional, driver de rede ou chave criada. Eles só recebem eventos de quem entrou.

`DISABLE` tira os dois até um `ENABLE` ou até o modem reiniciar. Cada mudança reconecta a porta USB, e o computador que usa o modem pelo cabo fica sem rede por alguns segundos. A resposta é um `STATUS` com `switching=1`; outro vem no fim.

A porta também se reconecta uma vez, uns 5 segundos depois de ligada, quando o computador não aceita a rede NCM (Windows 10 e telas de BIOS, por exemplo) e o modem troca para RNDIS. O teclado e o mouse voltam em seguida.

Duas opções ficam em `/etc/config/usbgadget` e valem depois de reiniciar:

```
uci set usbgadget.hid=function
uci set usbgadget.hid.bios=1
uci commit usbgadget
```

**`enabled=0`** (no lugar da linha `bios`): o teclado e o mouse nunca aparecem ao iniciar.

**`bios=1`**: o UEFI pode ignorar o teclado de um aparelho USB que se apresenta como composto (classe `EF/02/01`), como este. A opção muda a classe para `0`. Não é o padrão porque o Windows usa aquela classe para reconhecer a rede: com `bios=1`, a internet pelo cabo pode não funcionar nele. O Wi-Fi não muda.

## Teclas

Os nomes são **posições de um teclado americano**. Quem decide o caractere é o layout do computador: no ABNT2, `SEMICOLON` escreve `ç`. Para digitar texto, o cliente converte caracteres em teclas (`ferramentas/mifi_hid.py` faz isso para o americano e o ABNT2).

- Letras e números: `A`–`Z`, `0`–`9`
- Modificadores: `CTRL` `SHIFT` `ALT` `WIN` `RCTRL` `RSHIFT` `ALTGR` `RWIN`
- Edição: `ENTER` `ESC` `BACKSPACE` `TAB` `SPACE` `INSERT` `DELETE` `HOME` `END` `PAGEUP` `PAGEDOWN` `UP` `DOWN` `LEFT` `RIGHT`
- Símbolos: `MINUS` `EQUAL` `LEFTBRACKET` `RIGHTBRACKET` `BACKSLASH` `SEMICOLON` `APOSTROPHE` `GRAVE` `COMMA` `DOT` `SLASH` `INTLBACKSLASH` `INTLRO`
- Outras: `F1`–`F24` `CAPSLOCK` `NUMLOCK` `SCROLLLOCK` `PRINTSCREEN` `PAUSE` `MENU`
- Teclado numérico: `KP0`–`KP9` `KPDOT` `KPCOMMA` `KPSLASH` `KPASTERISK` `KPMINUS` `KPPLUS` `KPENTER`
- Qualquer outra: `#` e dois dígitos hexadecimais, o código da tecla no padrão USB HID, de `04` a `E7`. `#04` é o `A`

## Segurança

- Quem tem a chave controla o computador. Cuide dela como de uma senha.
- A chave não é enviada, mas **os eventos não são criptografados**: uma senha digitada assim pode ser lida por quem conseguir capturar o tráfego da rede do modem. Ali a proteção é a senha do Wi-Fi. Em rede em que não confia, use um túnel SSH até a porta 8089.
- Para trocar a chave, escreva 32 ou mais caracteres aleatórios em `/etc/mifi/hid.key`; vale a partir da próxima entrada. Se o arquivo não existir, `/etc/init.d/mifi-hid chave` cria outra.

## Fora da versão 1

Posição absoluta do ponteiro, teclas de mídia e leitura da luz do Caps Lock.

## O que já foi testado

Em um modem MSM8916 com a placa HMUF02-V05, com OpenWrt 25.12.7 e kernel 6.12.122, ligado a um computador Linux, inclusive depois da troca de NCM para RNDIS. Também em telas de BIOS de uma máquina virtual, sem sistema operacional: SeaBIOS com a configuração padrão, e UEFI (EDK2) com `bios=1`. **Não foi testado no UZ801 V3.0 nem no V2.1**, nem com Windows, macOS ou a BIOS de um computador real. A imagem deste projeto usa a mesma versão do kernel, com o suporte a USB HID embutido.
