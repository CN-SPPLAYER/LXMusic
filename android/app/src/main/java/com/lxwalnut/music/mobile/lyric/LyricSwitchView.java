package com.lxwalnut.music.mobile.lyric;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;
import android.text.TextPaint;
import android.text.TextUtils;
import android.view.View;
import android.view.animation.AlphaAnimation;
import android.view.animation.Animation;
import android.view.animation.AnimationSet;
import android.view.animation.TranslateAnimation;
import android.widget.TextSwitcher;
import android.widget.TextView;

import androidx.annotation.Nullable;

import java.util.ArrayList;

@SuppressLint({"ViewConstructor"})
public final class LyricSwitchView extends TextSwitcher {
  private final TextView textView;
  private final TextView textView2;
  private final ArrayList<TextView> viewArray;

  private boolean isShowAnima;

  private boolean isSingleLine;
  private boolean isWordMode = false;
  private static final int DEFAULT_NORMAL_TEXT_COLOR = 0xFF07C556;
  private static final int DEFAULT_WORD_UNPLAY_COLOR = 0xFFFFFFFF;
  private static final int DEFAULT_WORD_PLAYED_COLOR = 0xFF07C556;
  private int normalTextColor = DEFAULT_NORMAL_TEXT_COLOR;
  private int wordUnplayColor = DEFAULT_WORD_UNPLAY_COLOR;
  private int wordPlayedColor = DEFAULT_WORD_PLAYED_COLOR;

  private static int normalizeColor(int color, int fallback) {
    return Color.alpha(color) < 26 ? fallback : color;
  }

  public LyricSwitchView(Context context, boolean isSingleLine, boolean isShowAnima, PlayTimeProvider provider) {
    super(context);

    this.isShowAnima = isShowAnima;
    this.isSingleLine = isSingleLine;

    if (isSingleLine) {
      viewArray = new ArrayList<>(2);
      textView = new LyricTextView(context);
      textView2 = new LyricTextView(context);
      viewArray.add(textView);
      viewArray.add(textView2);

    } else {
      viewArray = new ArrayList<>(2);
      textView = new KaraokeTextView(context);
      textView2 = new KaraokeTextView(context);
      viewArray.add(textView);
      viewArray.add(textView2);
      for (TextView v : viewArray) {

        v.setEllipsize(TextUtils.TruncateAt.END);
      }
    }
    for (TextView v : viewArray) {
      if (v instanceof WordLyricView) ((WordLyricView) v).setPlayTimeProvider(provider);
    }
    setAnima();
    this.addView(textView);
    this.addView(textView2);
  }

  @Nullable
  public Animation inAnim(String str, float height) {
    AnimationSet animationSet = new AnimationSet(true);
    if (str == null) return null;

    TranslateAnimation translateAnimation;
    switch (str) {
      case "top":
        translateAnimation = new TranslateAnimation(0.0F, 0.0F, height, 0.0F);
        break;
      case "bottom":
        translateAnimation = new TranslateAnimation(0.0F, 0.0F, -height, 0.0F);
        break;
      case "left":
        translateAnimation = new TranslateAnimation(100.0F, 0.0F, 0.0F, 0.0F);
        break;
      case "right":
        translateAnimation = new TranslateAnimation(-100.0F, 0.0F, 0.0F, 0.0F);
        break;
      default: return null;
    }

    translateAnimation.setDuration(300L);
    AlphaAnimation alphaAnimation = new AlphaAnimation(0.0F, 1.0F);
    alphaAnimation.setDuration(300L);
    animationSet.addAnimation(translateAnimation);
    animationSet.addAnimation(alphaAnimation);
    return animationSet;
  }

  @Nullable
  public Animation outAnim(String str, float height) {
    AnimationSet animationSet = new AnimationSet(true);
    if (str == null) return null;

    TranslateAnimation translateAnimation;
    switch (str) {
      case "top":
        translateAnimation = new TranslateAnimation(0.0F, 0.0F, 0.0F, -height);
        break;
      case "bottom":
        translateAnimation = new TranslateAnimation(0.0F, 0.0F, 0.0F, height);
        break;
      case "left":
        translateAnimation = new TranslateAnimation(0.0F, -100.0F, 0.0F, 0.0F);
        break;
      case "right":
        translateAnimation = new TranslateAnimation(0.0F, 100.0F, 0.0F, 0.0F);
        break;
      default: return null;
    }
    translateAnimation.setDuration(300L);
    AlphaAnimation alphaAnimation = new AlphaAnimation(1.0F, 0.0F);
    alphaAnimation.setDuration(300L);
    animationSet.addAnimation(translateAnimation);
    animationSet.addAnimation(alphaAnimation);
    return animationSet;
  }

  private void setAnima() {
    if (textView == null) return;
    if (isShowAnima) {
      float size = textView.getTextSize();
      setInAnimation(inAnim("top", size));
      setOutAnimation(outAnim("top", size));
    } else {
      setInAnimation(null);
      setOutAnimation(null);
    }
  }

  public void setShowAnima(boolean showAnima) {
    isShowAnima = showAnima;
    setAnima();
  }

  public CharSequence getText() {
    View currentView = this.getCurrentView();
    return currentView == null ? "" : ((TextView)currentView).getText();
  }

  public TextPaint getPaint() {
    TextView v = (TextView)this.getCurrentView();
    if (v == null) return null;
    return v.getPaint();
  }

  public void setWidth(int i) {
    for (TextView v : viewArray) v.setWidth(i);
  }

  public void setTextColor(int i) {
    normalTextColor = normalizeColor(i, DEFAULT_NORMAL_TEXT_COLOR);
    int color = isWordMode ? wordUnplayColor : normalTextColor;
    for (TextView v : viewArray) v.setTextColor(color);
  }

  public void setWordColors(int unplayColor, int playedColor) {
    wordUnplayColor = normalizeColor(unplayColor, DEFAULT_WORD_UNPLAY_COLOR);
    wordPlayedColor = normalizeColor(playedColor, DEFAULT_WORD_PLAYED_COLOR);
    for (TextView v : viewArray) {
      if (v instanceof WordLyricView) {
        ((WordLyricView) v).setWordColors(wordUnplayColor, wordPlayedColor);
      }
    }
    if (isWordMode) {
      for (TextView v : viewArray) v.setTextColor(wordUnplayColor);
    }
  }

  public void setWordMode(boolean enabled) {
    isWordMode = enabled;
    for (TextView v : viewArray) {
      if (v instanceof WordLyricView) ((WordLyricView) v).setWordMode(enabled);
    }
    for (TextView v : viewArray) v.setTextColor(enabled ? wordUnplayColor : normalTextColor);
  }

  public void setWords(java.util.List<WordInfo> words, int lineStartMs) {
    for (TextView v : viewArray) {
      if (v instanceof WordLyricView) ((WordLyricView) v).setWords(words, lineStartMs);
    }
  }

  public void setBlockEnd(int blockEnd) {
    for (TextView v : viewArray) {
      if (v instanceof WordLyricView) ((WordLyricView) v).setBlockEnd(blockEnd);
    }
  }

  public void setLineEnd(int lineEndMs) {
    for (TextView v : viewArray) {
      if (v instanceof WordLyricView) ((WordLyricView) v).setLineEnd(lineEndMs);
    }
  }

  public void setLyricText(String text, java.util.List<WordInfo> words, int lineStartMs, int blockEnd, int lineEndMs) {
    View next = getNextView();
    for (TextView v : viewArray) {
      if (v != next) continue;
      if (v instanceof WordLyricView) {
        ((WordLyricView) v).setWords(words, lineStartMs);
        ((WordLyricView) v).setBlockEnd(blockEnd);
        ((WordLyricView) v).setLineEnd(lineEndMs);
      }
    }
    setText(text);
  }

  public void requestWordInvalidate() {
    for (TextView v : viewArray) v.postInvalidate();
  }

  public void setShadowColor(int i) {

    for (TextView v : viewArray) v.setShadowLayer(1.6f, 1.5f, 1.3f, i);
  }

  public void setSourceText(CharSequence str) {
    for (TextView v : viewArray) v.setText(str);
  }

  public void setLetterSpacings(float letterSpacing) {
    for (TextView v : viewArray) v.setLetterSpacing(letterSpacing);
  }

  public void setHeight(int i) {
    for (TextView v : viewArray) v.setHeight(i);
  }

  public void setTypeface(Typeface typeface) {
    for (TextView v : viewArray) v.setTypeface(typeface);
  }

  public void setSingleLine(boolean bool) {
    for (TextView v : viewArray) v.setSingleLine(bool);
  }

  public void setMaxLines(int i) {
    for (TextView v : viewArray) v.setMaxLines(i);
  }

  public void setTextSize(float f) {
    for (TextView v : viewArray) v.setTextSize(f);
    setAnima();
  }

  public void setGravity(int i) {
    for (TextView v : viewArray) v.setGravity(i);
  }

}
