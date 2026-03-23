import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */
import { Box, Text } from 'ink';
import { UserIdentity } from './UserIdentity.js';
import { Tips } from './Tips.js';
import { useSettings } from '../contexts/SettingsContext.js';
import { useConfig } from '../contexts/ConfigContext.js';
import { useUIState } from '../contexts/UIStateContext.js';
import { Banner } from './Banner.js';
import { useBanner } from '../hooks/useBanner.js';
import { useTips } from '../hooks/useTips.js';
import { theme } from '../semantic-colors.js';
import { ThemedGradient } from './ThemedGradient.js';
import { CliSpinner } from './CliSpinner.js';
import { isAppleTerminal } from '@google/gemini-cli-core';
import { longAsciiLogoCompactText } from './AsciiArt.js';
import { getAsciiArtWidth } from '../utils/textUtils.js';
const DEFAULT_ICON = `▝▜▄  
  ▝▜▄
 ▗▟▀ 
▝▀    `;
/**
 * The default Apple Terminal.app adds significant line-height padding between
 * rows. This breaks Unicode block-drawing characters that rely on vertical
 * adjacency (like half-blocks). This version is perfectly symmetric vertically,
 * which makes the padding gaps look like an intentional "scanline" design
 * rather than a broken image.
 */
const MAC_TERMINAL_ICON = `▝▜▄  
  ▝▜▄
  ▗▟▀
▗▟▀  `;
/**
 * The horizontal padding (in columns) required for metadata (version, identity, etc.)
 * when rendered alongside the ASCII logo.
 */
const LOGO_METADATA_PADDING = 20;
/**
 * The terminal width below which we switch to a narrow/column layout to prevent
 * UI elements from wrapping or overlapping.
 */
const NARROW_TERMINAL_BREAKPOINT = 60;
export const AppHeader = ({ version, showDetails = true }) => {
    const settings = useSettings();
    const config = useConfig();
    const { terminalWidth, bannerData, bannerVisible, updateInfo } = useUIState();
    const { bannerText } = useBanner(bannerData);
    const { showTips } = useTips();
    const authType = config.getContentGeneratorConfig()?.authType;
    const loggedOut = !authType;
    const showHeader = !(settings.merged.ui.hideBanner || config.getScreenReader());
    const ICON = isAppleTerminal() ? MAC_TERMINAL_ICON : DEFAULT_ICON;
    let logoTextArt = '';
    if (loggedOut) {
        const widthOfLongLogo = getAsciiArtWidth(longAsciiLogoCompactText) + LOGO_METADATA_PADDING;
        if (terminalWidth >= widthOfLongLogo) {
            logoTextArt = longAsciiLogoCompactText.trim();
        }
    }
    // If the terminal is too narrow to fit the icon and metadata (especially long nightly versions)
    // side-by-side, we switch to column mode to prevent wrapping.
    const isNarrow = terminalWidth < NARROW_TERMINAL_BREAKPOINT;
    const renderLogo = () => (_jsxs(Box, { flexDirection: "row", children: [_jsx(Box, { flexShrink: 0, children: _jsx(ThemedGradient, { children: ICON }) }), logoTextArt && (_jsx(Box, { marginLeft: 3, children: _jsx(Text, { color: theme.text.primary, children: logoTextArt }) }))] }));
    const renderMetadata = (isBelow = false) => (_jsxs(Box, { marginLeft: isBelow ? 0 : 2, flexDirection: "column", children: [_jsxs(Box, { children: [_jsx(Text, { bold: true, color: theme.text.primary, children: "Gemini CLI" }), _jsxs(Text, { color: theme.text.secondary, children: [" v", version] }), updateInfo && (_jsx(Box, { marginLeft: 2, children: _jsxs(Text, { color: theme.text.secondary, children: [_jsx(CliSpinner, {}), " Updating"] }) }))] }), showDetails && (_jsxs(_Fragment, { children: [_jsx(Box, { height: 1 }), settings.merged.ui.showUserIdentity !== false && (_jsx(UserIdentity, { config: config }))] }))] }));
    const useColumnLayout = !!logoTextArt || isNarrow;
    return (_jsxs(Box, { flexDirection: "column", children: [showHeader && (_jsxs(Box, { flexDirection: useColumnLayout ? 'column' : 'row', marginTop: 1, marginBottom: 1, paddingLeft: 1, children: [renderLogo(), useColumnLayout ? (_jsx(Box, { marginTop: 1, children: renderMetadata(true) })) : (renderMetadata(false))] })), bannerVisible && bannerText && (_jsx(Banner, { width: terminalWidth, bannerText: bannerText, isWarning: bannerData.warningText !== '' })), !(settings.merged.ui.hideTips || config.getScreenReader()) &&
                showTips && _jsx(Tips, { config: config })] }));
};
//# sourceMappingURL=AppHeader.js.map