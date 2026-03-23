import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { Text, Box } from 'ink';
import { theme } from '../../semantic-colors.js';
import { useSelectionList, } from '../../hooks/useSelectionList.js';
/**
 * Base component for selection lists that provides common UI structure
 * and keyboard navigation logic via the useSelectionList hook.
 *
 * This component handles:
 * - Radio button indicators
 * - Item numbering
 * - Scrolling for long lists
 * - Color theming based on selection/disabled state
 * - Keyboard navigation and numeric selection
 *
 * Specific components should use this as a base and provide
 * their own renderItem implementation for custom content.
 */
export function BaseSelectionList({ items, initialIndex = 0, onSelect, onHighlight, isFocused = true, showNumbers = true, showScrollArrows = false, maxItemsToShow = 10, wrapAround = true, focusKey, priority, selectedIndicator = '●', renderItem, }) {
    const { activeIndex } = useSelectionList({
        items,
        initialIndex,
        onSelect,
        onHighlight,
        isFocused,
        showNumbers,
        wrapAround,
        focusKey,
        priority,
    });
    const [scrollOffset, setScrollOffset] = useState(0);
    // Derive the effective scroll offset during render to avoid "no-selection" flicker.
    // This ensures that the visibleItems calculation uses an offset that includes activeIndex.
    let effectiveScrollOffset = scrollOffset;
    if (activeIndex < effectiveScrollOffset) {
        effectiveScrollOffset = activeIndex;
    }
    else if (activeIndex >= effectiveScrollOffset + maxItemsToShow) {
        effectiveScrollOffset = Math.max(0, Math.min(activeIndex - maxItemsToShow + 1, items.length - maxItemsToShow));
    }
    // Synchronize state if it changed during derivation
    if (effectiveScrollOffset !== scrollOffset) {
        setScrollOffset(effectiveScrollOffset);
    }
    const visibleItems = items.slice(effectiveScrollOffset, effectiveScrollOffset + maxItemsToShow);
    const numberColumnWidth = String(items.length).length;
    return (_jsxs(Box, { flexDirection: "column", children: [showScrollArrows && items.length > maxItemsToShow && (_jsx(Text, { color: effectiveScrollOffset > 0
                    ? theme.text.primary
                    : theme.text.secondary, children: "\u25B2" })), visibleItems.map((item, index) => {
                const itemIndex = effectiveScrollOffset + index;
                const isSelected = activeIndex === itemIndex;
                // Determine colors based on selection and disabled state
                let titleColor = theme.text.primary;
                let numberColor = theme.text.primary;
                if (isSelected) {
                    titleColor = theme.ui.focus;
                    numberColor = theme.ui.focus;
                }
                else if (item.disabled) {
                    titleColor = theme.text.secondary;
                    numberColor = theme.text.secondary;
                }
                if (!isFocused && !item.disabled) {
                    numberColor = theme.text.secondary;
                }
                if (!showNumbers) {
                    numberColor = theme.text.secondary;
                }
                const itemNumberText = `${String(itemIndex + 1).padStart(numberColumnWidth)}.`;
                return (_jsxs(Box, { alignItems: "flex-start", backgroundColor: isSelected ? theme.background.focus : undefined, children: [_jsx(Box, { minWidth: 2, flexShrink: 0, children: _jsx(Text, { color: isSelected ? theme.ui.focus : theme.text.primary, "aria-hidden": true, children: isSelected ? selectedIndicator : ' ' }) }), showNumbers && !item.hideNumber && (_jsx(Box, { marginRight: 1, flexShrink: 0, minWidth: itemNumberText.length, "aria-state": { checked: isSelected }, children: _jsx(Text, { color: numberColor, children: itemNumberText }) })), _jsx(Box, { flexGrow: 1, children: renderItem(item, {
                                isSelected,
                                titleColor,
                                numberColor,
                            }) })] }, item.key));
            }), showScrollArrows && items.length > maxItemsToShow && (_jsx(Text, { color: effectiveScrollOffset + maxItemsToShow < items.length
                    ? theme.text.primary
                    : theme.text.secondary, children: "\u25BC" }))] }));
}
//# sourceMappingURL=BaseSelectionList.js.map