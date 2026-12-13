package com.lxwalnut.music.mobile.lyric;

import android.content.Context;
import android.graphics.Canvas;
import android.text.Layout;
import android.text.TextPaint;
import android.widget.TextView;

import java.util.List;

public class KaraokeTextView extends TextView implements WordLyricView {
  private PlayTimeProvider playTimeProvider;
  private boolean isWordMode = false;
  private int textColor = 0xFF07C556;
  private int wordUnplayColor = 0xFFFFFFFF;
  private int wordPlayedColor = 0xFF07C556;
  private List<WordInfo> words = null;
  private int lineStartMs = 0;
  private int lineEndMs = 0;
  private int blockEnd = 0;
  private final TextPaint basePaint = new TextPaint();
  private final TextPaint overlayPaint = new TextPaint();

  public KaraokeTextView(Context context) {
    super(context);
    basePaint.setAntiAlias(true);
    basePaint.setShadowLayer(0, 0, 0, 0);
    overlayPaint.setAntiAlias(true);
    overlayPaint.setShadowLayer(0, 0, 0, 0);
  }

  @Override
  public void setTextColor(int color) {
    textColor = color;
    getPaint().setColor(color);
    postInvalidate();
  }

  @Override
  public void setPlayTimeProvider(PlayTimeProvider provider) {
    playTimeProvider = provider;
  }

  @Override
  public void setWordMode(boolean enabled) {
    isWordMode = enabled;
    postInvalidate();
  }

  @Override
  public void setWordColors(int unplayColor, int playedColor) {
    wordUnplayColor = unplayColor;
    wordPlayedColor = playedColor;
    postInvalidate();
  }

  @Override
  public void setWords(List<WordInfo> words, int lineStartMs) {
    this.words = words;
    this.lineStartMs = lineStartMs;
    postInvalidate();
  }

  @Override
  public void setBlockEnd(int blockEnd) {
    this.blockEnd = blockEnd;
    postInvalidate();
  }

  @Override
  public void setLineEnd(int lineEndMs) {
    this.lineEndMs = lineEndMs;
    postInvalidate();
  }

  @Override
  protected void onDraw(Canvas canvas) {
    if (!isWordMode) {
      getPaint().setColor(textColor);
      super.onDraw(canvas);
      return;
    }

    Layout layout = getLayout();
    CharSequence text = getText();
    if (layout == null || layout.getLineCount() == 0 || text == null || text.length() == 0) {
      getPaint().setColor(textColor);
      super.onDraw(canvas);
      return;
    }

    int lineStart = layout.getLineStart(0);
    int currentLineLength = text.length();
    for (int i = 0; i < text.length(); i++) {
      if (text.charAt(i) == '\n') {
        currentLineLength = i;
        break;
      }
    }
    int ownEnd = blockEnd > 0 ? blockEnd : lineStart + currentLineLength;

    boolean hasWords = words != null && !words.isEmpty() && playTimeProvider != null;
    int elapsed = playTimeProvider != null ? playTimeProvider.getCurrentPlayTime() - lineStartMs : 0;
    int lineSpan = lineEndMs > lineStartMs ? lineEndMs - lineStartMs : 0;
    float progress;
    if (hasWords) {
      if (elapsed >= WordKaraoke.wordsEnd(words)) {
        progress = currentLineLength;
      } else {
        progress = Math.min(WordKaraoke.charProgressAt(words, elapsed), currentLineLength);
      }
    } else {
      float ratio = lineSpan > 0 ? Math.max(0f, Math.min(1f, elapsed / (float) lineSpan)) : 0f;
      progress = ratio * currentLineLength;
    }

    int paddingLeft = getTotalPaddingLeft();
    int paddingTop = getTotalPaddingTop();

    basePaint.set(getPaint());
    basePaint.setColor(wordUnplayColor);
    overlayPaint.set(getPaint());
    overlayPaint.setColor(wordPlayedColor);
    overlayPaint.setShadowLayer(0, 0, 0, 0);

    float ratio = currentLineLength > 0 ? Math.min(1f, progress / currentLineLength) : 0f;

    for (int i = 0; i < layout.getLineCount(); i++) {
      int start = layout.getLineStart(i);
      int end = Math.min(layout.getLineEnd(i), text.length());
      if (end <= start) continue;

      float x = paddingLeft + layout.getLineLeft(i);
      float top = paddingTop + layout.getLineTop(i);
      float bottom = paddingTop + layout.getLineBottom(i);
      float baseline = paddingTop + layout.getLineBaseline(i);
      float lineWidth = layout.getLineRight(i) - layout.getLineLeft(i);

      float lineProgress;
      float span;
      if (start < lineStart + currentLineLength) {
        span = Math.min(end, ownEnd) - start;
        lineProgress = Math.max(0f, Math.min(progress - (start - lineStart), span));
      } else if (start < ownEnd) {
        span = end - start;
        lineProgress = ratio * span;
      } else {
        span = end - start;
        lineProgress = 0f;
      }
      drawSplitLine(canvas, layout, text, start, end, x, top, bottom, baseline, lineWidth, lineProgress, span);
    }

    if (hasWords && playTimeProvider.isPlaying() && elapsed < WordKaraoke.wordsEnd(words)) {
      postInvalidateOnAnimation();
    } else if (!hasWords && playTimeProvider != null && playTimeProvider.isPlaying() && elapsed < lineSpan) {
      postInvalidateOnAnimation();
    }
  }

  private void drawSplitLine(
    Canvas canvas,
    Layout layout,
    CharSequence text,
    int start,
    int end,
    float x,
    float top,
    float bottom,
    float baseline,
    float lineWidth,
    float lineProgress,
    float span
  ) {
    if (lineProgress <= 0f) {
      canvas.drawText(text, start, end, x, baseline, basePaint);
      return;
    }
    if (lineProgress >= span) {
      canvas.drawText(text, start, end, x, baseline, overlayPaint);
      return;
    }

    int whole = (int) Math.floor(lineProgress);
    float fraction = lineProgress - whole;
    float playedWidth = layout.getPrimaryHorizontal(start + whole) - layout.getPrimaryHorizontal(start);
    if (Float.isNaN(playedWidth)) playedWidth = 0f;
    if (fraction > 0.001f && start + whole < end) {
      float left = layout.getPrimaryHorizontal(start + whole);
      float right = layout.getPrimaryHorizontal(start + whole + 1);
      if (!Float.isNaN(left) && !Float.isNaN(right) && right > left) {
        playedWidth += (right - left) * fraction;
      }
    }
    if (playedWidth > lineWidth) playedWidth = lineWidth;

    canvas.save();
    canvas.clipRect(x - 48f, top - 30f, x + playedWidth, bottom + 30f);
    canvas.drawText(text, start, end, x, baseline, overlayPaint);
    canvas.restore();

    canvas.save();
    canvas.clipRect(x + playedWidth, top - 30f, x + lineWidth + 48f, bottom + 30f);
    canvas.drawText(text, start, end, x, baseline, basePaint);
    canvas.restore();
  }
}
