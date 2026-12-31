# SPDX-License-Identifier: GPL-3.0-or-later
include $(TOPDIR)/rules.mk

PKG_NAME:=mifi-uz801
PKG_VERSION:=0.1.0
PKG_RELEASE:=1
PKG_LICENSE:=GPL-3.0-or-later Apache-2.0 GPL-2.0-only

include $(INCLUDE_DIR)/package.mk

define Package/mifi-uz801
  SECTION:=luci
  CATEGORY:=LuCI
  TITLE:=Interface, LEDs e registro de sinal do modem UZ801 V3.0
  URL:=https://github.com/xToshiro/mifi-uz801-openwrt
  PKGARCH:=all
  DEPENDS:=+luci-theme-bootstrap +msm89xx-scripts +ucode +ucode-mod-fs +lua +luci-lib-nixio
endef

define Build/Prepare
endef

define Build/Compile
endef

define Package/mifi-uz801/install
	$(CP) ./raiz/. $(1)/
	find $(1) -type d -exec chmod 755 {} +
	find $(1) -type f -exec chmod 644 {} +
	chmod 755 $(1)/usr/sbin/* $(1)/usr/libexec/* $(1)/etc/init.d/* $(1)/etc/uci-defaults/*
	$(SED) 's/@VERSAO@/$(PKG_VERSION)/' $(1)/www/luci-static/resources/view/mifi/sobre.js
endef

$(eval $(call BuildPackage,mifi-uz801))
