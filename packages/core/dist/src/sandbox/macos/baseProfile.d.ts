/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */
/**
 * The base macOS Seatbelt (SBPL) profile for tool execution.
 *
 * This uses a strict allowlist (deny default) but imports Apple's base system profile
 * to handle undocumented internal dependencies, sysctls, and IPC mach ports required
 * by standard tools to avoid "Abort trap: 6".
 */
export declare const BASE_SEATBELT_PROFILE = "(version 1)\n(deny default)\n\n(import \"system.sb\")\n\n; Core execution requirements\n(allow process-exec)\n(allow process-fork)\n(allow signal (target same-sandbox))\n(allow process-info* (target same-sandbox))\n\n; Allow basic read access to system frameworks and libraries required to run\n(allow file-read*\n  (subpath \"/System\")\n  (subpath \"/usr/lib\")\n  (subpath \"/usr/share\")\n  (subpath \"/usr/bin\")\n  (subpath \"/bin\")\n  (subpath \"/sbin\")\n  (subpath \"/usr/local/bin\")\n  (subpath \"/opt/homebrew\")\n  (subpath \"/Library\")\n  (subpath \"/private/var/run\")\n  (subpath \"/private/var/db\")\n  (subpath \"/private/etc\")\n)\n\n; PTY and Terminal support\n(allow pseudo-tty)\n(allow file-read* file-write* file-ioctl (literal \"/dev/ptmx\"))\n(allow file-read* file-write* file-ioctl (regex #\"^/dev/ttys[0-9]+\"))\n\n; Allow read/write access to temporary directories and common device nodes\n(allow file-read* file-write*\n  (literal \"/dev/null\")\n  (literal \"/dev/zero\")\n  (subpath \"/tmp\")\n  (subpath \"/private/tmp\")\n  (subpath (param \"TMPDIR\"))\n)\n\n; Workspace access using parameterized paths\n(allow file-read* file-write*\n  (subpath (param \"WORKSPACE\"))\n)\n";
/**
 * The network-specific macOS Seatbelt (SBPL) profile rules.
 *
 * These rules are appended to the base profile when network access is enabled,
 * allowing standard socket creation, DNS resolution, and TLS certificate validation.
 */
export declare const NETWORK_SEATBELT_PROFILE = "\n; Network Access\n(allow network*)\n\n(allow system-socket\n  (require-all\n    (socket-domain AF_SYSTEM)\n    (socket-protocol 2)\n  )\n)\n\n(allow mach-lookup\n    (global-name \"com.apple.bsd.dirhelper\")\n    (global-name \"com.apple.system.opendirectoryd.membership\")\n    (global-name \"com.apple.SecurityServer\")\n    (global-name \"com.apple.networkd\")\n    (global-name \"com.apple.ocspd\")\n    (global-name \"com.apple.trustd.agent\")\n    (global-name \"com.apple.mDNSResponder\")\n    (global-name \"com.apple.mDNSResponderHelper\")\n    (global-name \"com.apple.SystemConfiguration.DNSConfiguration\")\n    (global-name \"com.apple.SystemConfiguration.configd\")\n)\n\n(allow sysctl-read\n  (sysctl-name-regex #\"^net.routetable\")\n)\n";
