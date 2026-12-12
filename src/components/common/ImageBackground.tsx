
import { forwardRef } from 'react'
import { View, StyleSheet, Image } from 'react-native'
import type { ImageBackgroundProps as _ImageBackgroundProps } from 'react-native'

interface ImageBackgroundProps extends Omit<_ImageBackgroundProps, 'source'> {
  source?: _ImageBackgroundProps['source'] | null
}

export default forwardRef<View, ImageBackgroundProps>(
  ({ children, style, imageStyle, imageRef, importantForAccessibility, source, ...props }, ref) => {
    const flattenedStyle = StyleSheet.flatten(style)
    return (
      <View
        accessibilityIgnoresInvertColors={true}
        importantForAccessibility={importantForAccessibility}
        ref={ref}
        style={style}
      >
        {source == null ? null : (
          <Image
            {...props}
            source={source}
            importantForAccessibility={importantForAccessibility}
            style={[
              StyleSheet.absoluteFill,
              {
                width: flattenedStyle?.width,
                height: flattenedStyle?.height,
              },
              imageStyle,
            ]}
            ref={imageRef}
          />
        )}
        {children}
      </View>
    )
  }
)

export const prefetch = async (url: string) => {
  return Image.prefetch(url)
}
