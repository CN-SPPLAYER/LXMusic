package com.lxwalnut.music.mobile.lyric;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.text.TextPaint;
import android.view.Gravity;
import android.widget.TextView;

import java.util.List;

@SuppressLint("AppCompatCustomView")
public class LyricTextView extends TextView implements WordLyricView {
  private boolean isStop = true;
  private float textLength = 0F;
  private float viewWidth = 0F;
  private float viewHeight = 0F;
  private final float SPEED_LIMIT = 0.135F;
  private float speed;
  private float xx = 0F;
  private int gravityVertical = Gravity.TOP;
  private int gravityHorizontal = Gravity.CENTER;
  private float y = 0F;
  private String text = null;
  private final Paint mPaint;
  private final TextPaint overlayPaint;
  private final TextPaint unplayPaint;
  private PlayTimeProvider playTimeProvider;
  private boolean isWordMode = false;
  private int wordUnplayColor = 0xFFFFFFFF;
  private int wordPlayedColor = 0xFF07C556;
  private List<WordInfo> words = null;
  private int lineStartMs = 0;
  private int lineEndMs = 0;
  private final Runnable mStartScrollRunnable;
  private final Runnable invalidateRunnable;
  public static final int startScrollDelay = 1500;
  public static final int invalidateDelay = 10;

  public LyricTextView(Context context) {
    super(context);
    mStartScrollRunnable = LyricTextView.this::startScroll;
    invalidateRunnable = LyricTextView.this::invalidate;
    mPaint = getPaint();
    overlayPaint = new TextPaint(mPaint);
    unplayPaint = new TextPaint(mPaint);
    speed = SPEED_LIMIT * getTextSize();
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
  public void setBlockEnd(int blockEnd) {}

  @Override
  public void setLineEnd(int lineEndMs) {
    this.lineEndMs = lineEndMs;
    postInvalidate();
  }

  private void init() {
    xx = 0.0F;
    textLength = getTextLength();

  }

  @Override
  protected void onDetachedFromWindow() {
    removeCallbacks(mStartScrollRunnable);
    super.onDetachedFromWindow();
  }

  @Override
  protected void onTextChanged(CharSequence text, int start, int lengthBefore, int lengthAfter) {
    super.onTextChanged(text, start, lengthBefore, lengthAfter);
    stopScroll();
    this.text = text.toString();
    init();
    postInvalidate();
    postDelayed(mStartScrollRunnable, startScrollDelay);
  }

  @Override
  public void setTextColor(int color) {
    if (mPaint != null) mPaint.setColor(color);
    postInvalidate();
  }

  @Override
  public void setShadowLayer(float radius, float dx, float dy, int shadowColor) {
    if (mPaint != null) mPaint.setShadowLayer(radius, dx, dy, shadowColor);
    if (overlayPaint != null) overlayPaint.setShadowLayer(radius, dx, dy, shadowColor);
    post(mStartScrollRunnable);
  }

  @Override
  public void setTypeface(android.graphics.Typeface tf) {
    super.setTypeface(tf);
    if (overlayPaint != null) overlayPaint.setTypeface(tf);
    if (unplayPaint != null) unplayPaint.setTypeface(tf);
  }

  @Override
  public void setTextSize(float size) {
    super.setTextSize(size);
    if (overlayPaint != null) overlayPaint.setTextSize(size);
    if (unplayPaint != null) unplayPaint.setTextSize(size);
    speed = SPEED_LIMIT * size;
    if (text == null) return;
    post(mStartScrollRunnable);
  }

  @Override
  public void setWidth(int pixels) {
    super.setWidth(pixels);
    viewWidth = pixels;
    if (text == null) return;
    post(mStartScrollRunnable);
  }

  @Override
  public void setHeight(int pixels) {
    super.setHeight(pixels);
    viewHeight = pixels;
    y = getDrawY();
    if (text == null) return;
    post(mStartScrollRunnable);
  }

  @Override
  public void setGravity(int gravity) {
    if ((gravity & Gravity.RELATIVE_HORIZONTAL_GRAVITY_MASK) == 0) {
      gravity |= Gravity.START;
    }
    if ((gravity & Gravity.VERTICAL_GRAVITY_MASK) == 0) {
      gravity |= Gravity.TOP;
    }

    gravityVertical = gravity & Gravity.VERTICAL_GRAVITY_MASK;
    gravityHorizontal = gravity & Gravity.RELATIVE_HORIZONTAL_GRAVITY_MASK;

    y = getDrawY();

    if (text == null) return;
    post(mStartScrollRunnable);
  }

  @Override
  protected void onDraw(Canvas canvas) {
    float mSpeed = speed;
    if (text != null) {
      if (isWordMode && playTimeProvider != null) {
        drawWordText(canvas);
      } else if (isWordMode) {
        overlayPaint.setColor(wordPlayedColor);
        canvas.drawText(text, getDrawX(), y, overlayPaint);
      } else {
        canvas.drawText(text, getDrawX(), y, mPaint);
      }
      if (getText().length() >= 20) {
        mSpeed += mSpeed;
      }
    }

    if (!isStop) {
      if (viewWidth - xx + mSpeed >= textLength) {
        xx = viewWidth - textLength - 2;
        stopScroll();
      } else {
        xx -= mSpeed;
      }

      invalidateAfter();
    }

  }

  private void drawWordText(Canvas canvas) {
    int elapsed = playTimeProvider.getCurrentPlayTime() - lineStartMs;
    boolean hasWords = words != null && !words.isEmpty();
    int lineSpan = lineEndMs > lineStartMs ? lineEndMs - lineStartMs : 0;
    float progress;
    int endMs;
    if (hasWords) {
      endMs = WordKaraoke.wordsEnd(words);
      progress = elapsed >= endMs ? text.length() : WordKaraoke.charProgressAt(words, elapsed);
    } else {
      endMs = lineSpan;
      float ratio = lineSpan > 0 ? Math.max(0f, Math.min(1f, elapsed / (float) lineSpan)) : 0f;
      progress = ratio * text.length();
    }
    if (progress > text.length()) progress = text.length();

    overlayPaint.setColor(wordPlayedColor);
    unplayPaint.set(mPaint);
    unplayPaint.setColor(wordUnplayColor);
    float startX = getDrawX();
    if (progress <= 0f) {
      canvas.drawText(text, startX, y, unplayPaint);
    } else if (progress >= text.length()) {
      canvas.drawText(text, startX, y, overlayPaint);
    } else {
      int whole = (int) Math.floor(progress);
      float fraction = progress - whole;
      if (whole > text.length()) whole = text.length();
      float playedWidth = mPaint.measureText(text, 0, whole);
      if (fraction > 0.001f && whole < text.length()) {
        playedWidth += mPaint.measureText(text, whole, whole + 1) * fraction;
      }
      canvas.save();
      canvas.clipRect(startX - 48f, -30f, startX + playedWidth, getHeight() + 30f);
      canvas.drawText(text, startX, y, overlayPaint);
      canvas.restore();
      canvas.save();
      canvas.clipRect(startX + playedWidth, -30f, startX + textLength + 48f, getHeight() + 30f);
      canvas.drawText(text, startX, y, unplayPaint);
      canvas.restore();
    }

    if (playTimeProvider.isPlaying() && elapsed < endMs) {
      postInvalidateOnAnimation();
    }
  }

  private void invalidateAfter() {
    removeCallbacks(invalidateRunnable);
    postDelayed(invalidateRunnable, invalidateDelay);
  }

  private void startScroll() {
    init();
    isStop = false;
    postInvalidate();
  }

  private void stopScroll() {
    isStop = true;
    removeCallbacks(mStartScrollRunnable);
    postInvalidate();
  }

  private float getTextLength() {
    return mPaint == null ? 0.0F : mPaint.measureText(text);
  }

  private float getDrawY() {
    Paint.FontMetrics fontMetrics = mPaint.getFontMetrics();
    float top = fontMetrics.top;
    float bottom = fontMetrics.bottom;
    float ascent = fontMetrics.ascent;

    float y;

    switch (gravityVertical) {
      case Gravity.CENTER_VERTICAL:
        y = viewHeight / 2F + (bottom - top) / 2 - bottom;
        break;
      case Gravity.BOTTOM:
        y = viewHeight - bottom;
        break;
      default:
        y = -ascent;
        break;
    }
    return y;
  }

  private float getDrawX() {
    float x;
    if (textLength < viewWidth) {
      switch (gravityHorizontal) {
        case Gravity.CENTER_HORIZONTAL:
          x = (viewWidth - textLength) / 2;
          break;
        case Gravity.END:
          x = viewWidth - textLength;
          break;
        default:
          x = 0;
          break;
      }
      isStop = true;
    } else {
      x = xx;
    }
    return x;
  }

}
