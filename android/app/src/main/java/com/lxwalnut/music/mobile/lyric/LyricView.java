package com.lxwalnut.music.mobile.lyric;

import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Point;
import android.graphics.Typeface;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.Display;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.OrientationEventListener;
import android.view.View;
import android.view.WindowManager;
import android.widget.ImageView;
import android.widget.FrameLayout;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.WritableMap;

import java.util.ArrayList;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.lxwalnut.music.mobile.R;

public class LyricView extends Activity implements View.OnTouchListener {
  LyricSwitchView textView = null;
  WindowManager windowManager = null;
  WindowManager.LayoutParams layoutParams = null;
  private ImageView lockIcon = null;
  private WindowManager.LayoutParams lockIconParams = null;
  private Handler lockIconHandler = new Handler();
  private Runnable hideLockIconRunnable = this::hideLockIcon;
  final private ReactApplicationContext reactContext;
  final private LyricEvent lyricEvent;
  final private PlayTimeProvider playTimeProvider;

  private float lastX;
  private float lastY;
  private float nowX;
  private float nowY;
  private float tranX;
  private float tranY;
  private float prevViewPercentageX = 0;
  private float prevViewPercentageY = 0;
  private float widthPercentage = 1f;

  private float preY = 0;

  private boolean isLock = false;
  private boolean isSingleLine = false;
  private boolean isShowToggleAnima = false;
  private boolean isMoved = false;
  private String unplayColor = "rgba(255, 255, 255, 1)";
  private String playedColor = "rgba(7, 197, 86, 1)";
  private String shadowColor = "rgba(0, 0, 0, 0.15)";
  private boolean isWordByWord = false;
  private String wordUnplayColor = "rgba(255, 255, 255, 1)";
  private String wordPlayedColor = "rgba(7, 197, 86, 1)";
  private static final int DEFAULT_TEXT_COLOR = 0xFF07C556;
  private static final int DEFAULT_WORD_UNPLAY_COLOR = 0xFFFFFFFF;

  private String textX = "LEFT";
  private String textY = "TOP";
  private float alpha = 1f;
  private float textSize = 18f;
  private int maxWidth = 0;
  private int maxHeight = 0;

  private int maxLineNum = 5;

  private String currentLyric = "落雪音乐 ^-^";
  private String currentMainText = "";
  private ArrayList<String> currentExtendedLyrics = new ArrayList<>();
  private ArrayList<WordInfo> currentWords = null;
  private String typefacePath = "";
  private int currentLineTime = 0;
  private int currentOwnLineCount = 0;
  private int currentBlockEnd = 0;
  private int currentLineEnd = 0;

  private int mLastRotation;
  private OrientationEventListener orientationEventListener = null;

  final Handler fixViewPositionHandler;
  final Runnable fixViewPositionRunnable = this::updateViewPosition;

  LyricView(ReactApplicationContext reactContext, LyricEvent lyricEvent, PlayTimeProvider playTimeProvider) {
    this.reactContext = reactContext;
    this.lyricEvent = lyricEvent;
    this.playTimeProvider = playTimeProvider;
    fixViewPositionHandler = new Handler();
  }

  private void listenOrientationEvent() {
    if (orientationEventListener == null) {
      orientationEventListener = new OrientationEventListener(reactContext, SensorManager.SENSOR_DELAY_NORMAL) {
        @Override
        public void onOrientationChanged(int orientation) {
          Display display = windowManager.getDefaultDisplay();
          int rotation = display.getRotation();
          if(rotation != mLastRotation){

            fixViewPositionHandler.postDelayed(fixViewPositionRunnable, 300);
          }
          mLastRotation = rotation;
        }
      };
    }

    if (orientationEventListener.canDetectOrientation()) {
      orientationEventListener.enable();
    }
  }
  private void removeOrientationEvent() {
    if (orientationEventListener == null) return;
    orientationEventListener.disable();

  }

  private void createLockIcon() {
    if (lockIcon != null) {
      hideLockIcon();
      lockIcon = null;
    }
    lockIcon = new ImageView(reactContext);

    lockIcon.setImageResource(R.drawable.ic_lock_outline);
    lockIcon.setOnClickListener(v -> {
      lockView();
      sendLockEvent(true);
    });
    lockIcon.setBackgroundResource(R.drawable.rounded_corner);
    lockIcon.setPadding(10, 10, 10, 10);
    lockIcon.setAlpha(0.6f);
    lockIcon.setVisibility(View.GONE);

    lockIconParams = new WindowManager.LayoutParams();
    lockIconParams.type = layoutParams.type;
    lockIconParams.flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL;
    lockIconParams.format = PixelFormat.TRANSPARENT;
    lockIconParams.gravity = Gravity.TOP | Gravity.START;
    float density = reactContext.getResources().getDisplayMetrics().density;
    int size = (int) (32 * density);
    lockIconParams.width = size;
    lockIconParams.height = size;
  }

  private void showLockIcon() {
    if (lockIcon == null) return;
    lockIconHandler.removeCallbacks(hideLockIconRunnable);
    float density = reactContext.getResources().getDisplayMetrics().density;
    int size = (int) (32 * density);
    lockIconParams.x = layoutParams.x + (layoutParams.width / 2) - (size / 2);
    lockIconParams.y = Math.max(0, layoutParams.y - size - (int)(10 * density));

    if (lockIcon.getParent() == null) {
        windowManager.addView(lockIcon, lockIconParams);
    } else {
        windowManager.updateViewLayout(lockIcon, lockIconParams);
    }
    lockIcon.setVisibility(View.VISIBLE);
    lockIconHandler.postDelayed(hideLockIconRunnable, 1200);
  }

  private void hideLockIcon() {
    if (lockIcon != null && lockIcon.getParent() != null) {
      lockIcon.setVisibility(View.GONE);
      windowManager.removeView(lockIcon);
    }
  }

  private int getLayoutParamsFlags() {
    int flag = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE |
      WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL |
      WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN |
      WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS;

    if (isLock) {
      flag |= WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
    }

    return flag;
  }

  private boolean updateWH() {
    if (windowManager == null) return false;
    Display display = windowManager.getDefaultDisplay();
    Point size = new Point();
    display.getRealSize(size);
    if (maxWidth == size.x && maxHeight == size.y) return false;
    maxWidth = size.x;
    maxHeight = size.y;
    return true;
  }

  private void setLayoutParamsHeight() {
    if (textView == null) return;
    int height = textView.getPaint().getFontMetricsInt(null) * maxLineNum;
    if (height > maxHeight - 100) height = maxHeight - 100;
    layoutParams.height = height;
    textView.setHeight(height);
  }

  private void fixViewPosition() {
    int maxX = maxWidth - layoutParams.width;
    int x = (int)(maxWidth * prevViewPercentageX);
    if (x < 0) x = 0;
    else if (x > maxX) x = maxX;
    if (layoutParams.x != x) layoutParams.x = x;

    setLayoutParamsHeight();

    int maxY = maxHeight - layoutParams.height;
    int y = (int)(maxHeight * prevViewPercentageY);
    if (y < 0) y = 0;
    else if (y > maxY) y = maxY;
    if (layoutParams.y != y) layoutParams.y = y;
  }

  private void updateViewPosition() {
    if (!updateWH()) return;

    int width = (int)(maxWidth * widthPercentage);
    if (layoutParams.width != width) {
      layoutParams.width = width;
      if (textView != null) textView.setWidth(width);
    }

    fixViewPosition();

    windowManager.updateViewLayout(textView, layoutParams);
  }

  public void sendPositionEvent(float x, float y) {
    WritableMap params = Arguments.createMap();
    params.putDouble("x", x);
    params.putDouble("y", y);
    lyricEvent.sendEvent(lyricEvent.SET_VIEW_POSITION, params);
  }

  public void sendLockEvent(boolean isLock) {
    WritableMap params = Arguments.createMap();
    params.putBoolean("isLock", isLock);
    lyricEvent.sendEvent(lyricEvent.SET_VIEW_LOCK, params);
  }

  public void showLyricView(Bundle options) {
    isLock = options.getBoolean("isLock", isLock);
    isSingleLine = options.getBoolean("isSingleLine", isSingleLine);
    isShowToggleAnima = options.getBoolean("isShowToggleAnima", isShowToggleAnima);
    unplayColor = options.getString("unplayColor", unplayColor);
    playedColor = options.getString("playedColor", playedColor);
    shadowColor = options.getString("shadowColor", shadowColor);
    isWordByWord = options.getBoolean("isWordByWord", isWordByWord);
    wordUnplayColor = options.getString("wordUnplayColor", wordUnplayColor);
    wordPlayedColor = options.getString("wordPlayedColor", wordPlayedColor);
    typefacePath = options.getString("fontPath", typefacePath);
    prevViewPercentageX = (float) options.getDouble("lyricViewX", 0f) / 100f;
    prevViewPercentageY = (float) options.getDouble("lyricViewY", 0f) / 100f;
    textX = options.getString("textX", textX);
    textY = options.getString("textY", textY);
    alpha = (float) options.getDouble("alpha", alpha);
    textSize = (float) options.getDouble("textSize", textSize);
    widthPercentage = (float) options.getDouble("width", 100) / 100f;
    maxLineNum = (int) options.getDouble("maxLineNum", maxLineNum);
    Log.d("Lyric", "showLyricView: playedColor=" + playedColor
      + " shadowColor=" + shadowColor
      + " alpha=" + alpha
      + " textSize=" + textSize
      + " singleLine=" + isSingleLine
      + " width=" + widthPercentage
      + " maxLineNum=" + maxLineNum
      + " x=" + prevViewPercentageX
      + " y=" + prevViewPercentageY);
    handleShowLyric();
    listenOrientationEvent();
  }
  public void showLyricView() {
    try {
      handleShowLyric();
    } catch (Exception e) {
      Log.e("Lyric", e.getMessage());
      return;
    }
    listenOrientationEvent();
  }
  private static final Pattern COLOR_RE =
    Pattern.compile("rgba? *\\( *(\\d+), *(\\d+), *(\\d+)(?:, *([\\d.]+))? *\\)");

  public static int parseColor(String input) {
    Integer color = parseColorOrNull(input);
    if (color == null) {
      Log.w("Lyric", "parseColor: unrecognized color " + input + ", use black");
      return Color.BLACK;
    }
    return color;
  }

  private static Integer parseColorOrNull(String input) {
    if (input == null) return null;
    String value = input.trim();
    if (value.length() == 0) return null;
    if (value.startsWith("#")) {
      try {
        return Color.parseColor(value);
      } catch (IllegalArgumentException err) {
        return null;
      }
    }
    Matcher m = COLOR_RE.matcher(value);
    if (!m.matches()) return null;
    int red = Integer.parseInt(m.group(1));
    int green = Integer.parseInt(m.group(2));
    int blue = Integer.parseInt(m.group(3));
    float a = 1;
    if (m.group(4) != null) a = Float.parseFloat(m.group(4));
    return Color.argb((int) (a * 255), red, green, blue);
  }

  private int lastValidTextColor = DEFAULT_TEXT_COLOR;

  private int parseTextColor(String input) {
    Integer color = parseColorOrNull(input);
    if (color != null && Color.alpha(color) >= 26) {
      lastValidTextColor = color;
      return color;
    }
    Log.w("Lyric", "parseTextColor: unusable (" + input + "), keep previous " + lastValidTextColor);
    return lastValidTextColor;
  }

  private int parseTextColor(String input, int fallback) {
    Integer color = parseColorOrNull(input);
    if (color != null && Color.alpha(color) >= 26) {
      lastValidTextColor = color;
      return color;
    }
    Log.w("Lyric", "parseTextColor: unusable (" + input + "), fallback " + fallback);
    return fallback;
  }

  private void createTextView() {
    textView = new LyricSwitchView(reactContext, isSingleLine, isShowToggleAnima, playTimeProvider);
    textView.setText("");
    textView.setText(currentLyric);

    textView.setWordColors(
      parseTextColor(wordUnplayColor, DEFAULT_WORD_UNPLAY_COLOR),
      parseTextColor(wordPlayedColor, DEFAULT_TEXT_COLOR));
    textView.setWordMode(isWordByWord);
    textView.setTextColor(parseTextColor(playedColor));
    textView.setWords(currentWords, currentLineTime);
    textView.setBlockEnd(currentBlockEnd);
    textView.setLineEnd(currentLineEnd);
    textView.setShadowColor(parseColor(shadowColor));
    textView.setAlpha(alpha);
    textView.setTextSize(textSize);
    textView.setTypeface(loadTypeface());

    textView.setOnTouchListener(this);

    int textPositionX;
    int textPositionY;
    switch (textX) {
      case "CENTER":
        textPositionX = Gravity.CENTER;
        break;
      case "RIGHT":
        textPositionX = Gravity.END;
        break;
      case "Left":
      default:
        textPositionX = Gravity.START;
        break;
    }
    switch (textY) {
      case "CENTER":
        textPositionY = Gravity.CENTER;
        break;
      case "BOTTOM":
        textPositionY = Gravity.BOTTOM;
        break;
      case "TOP":
      default:
        textPositionY = Gravity.TOP;
        break;
    }
    textView.setGravity(textPositionX | textPositionY);

    if (!isSingleLine) {
      textView.setMaxLines(maxLineNum);
    }
  }
  private void handleShowLyric() {
    if (windowManager == null) {
      windowManager = (WindowManager) reactContext.getSystemService(Context.WINDOW_SERVICE);
      layoutParams = new WindowManager.LayoutParams();

      DisplayMetrics outMetrics = new DisplayMetrics();
      windowManager.getDefaultDisplay().getMetrics(outMetrics);

    }

    if (textView != null) {
      windowManager.removeView(textView);
    }

    createTextView();

    layoutParams.type = Build.VERSION.SDK_INT < Build.VERSION_CODES.O ?
      WindowManager.LayoutParams.TYPE_SYSTEM_ALERT :
      WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY;

    layoutParams.flags = getLayoutParamsFlags();
    if (isLock) {
      textView.setBackgroundColor(Color.TRANSPARENT);

      if (Build.VERSION.SDK_INT > Build.VERSION_CODES.R) {
        layoutParams.alpha = 0.8f;
      }
    } else {
      textView.setBackgroundResource(R.drawable.rounded_corner);

      if (Build.VERSION.SDK_INT > Build.VERSION_CODES.R) {
        layoutParams.alpha = 1.0f;
      }
    }

    layoutParams.gravity = Gravity.TOP | Gravity.START;

    updateWH();

    layoutParams.width = (int)(maxWidth * widthPercentage);
    textView.setWidth(layoutParams.width);
    setLayoutParamsHeight();

    layoutParams.x = (int)(maxWidth * prevViewPercentageX);
    layoutParams.y = (int)(maxHeight * prevViewPercentageY);

    fixViewPosition();

    layoutParams.format = PixelFormat.TRANSPARENT;

    windowManager.addView(textView, layoutParams);
  }

  public void setLyric(String text, ArrayList<String> extendedLyrics, ArrayList<WordInfo> words, int lineTime, int ownLineCount, int lineEnd) {
    int lineLimit = isSingleLine ? 0 : maxLineNum - 1;
    int own = Math.max(0, Math.min(ownLineCount, lineLimit));
    StringBuilder builder = new StringBuilder(text);
    int ownEnd = text.length();
    for (int i = 0; i < own && i < extendedLyrics.size(); i++) {
      String lrc = extendedLyrics.get(i);
      builder.append("\n").append(lrc);
      ownEnd += lrc.length() + 1;
    }
    for (int i = own; i < extendedLyrics.size() && i < lineLimit; i++) {
      builder.append("\n").append(extendedLyrics.get(i));
    }
    String display = builder.toString();
    if (display.equals(currentLyric) && extendedLyrics.equals(currentExtendedLyrics)
      && lineTime == currentLineTime && ownEnd == currentBlockEnd && lineEnd == currentLineEnd) return;
    currentLyric = display;
    currentMainText = text;
    currentExtendedLyrics = extendedLyrics;
    currentWords = words;
    currentLineTime = lineTime;
    currentOwnLineCount = ownLineCount;
    currentBlockEnd = ownEnd;
    currentLineEnd = lineEnd;
    if (textView == null) return;
    textView.setLyricText(display, words, lineTime, currentBlockEnd, currentLineEnd);
  }

  public void setWordByWord(boolean enabled) {
    isWordByWord = enabled;
    if (textView == null) return;
    textView.setWordColors(
      parseTextColor(wordUnplayColor, DEFAULT_WORD_UNPLAY_COLOR),
      parseTextColor(wordPlayedColor, DEFAULT_TEXT_COLOR));
    textView.setWordMode(enabled);
    textView.setTextColor(parseTextColor(playedColor));
    textView.setWords(currentWords, currentLineTime);
    textView.setBlockEnd(currentBlockEnd);
    textView.setLineEnd(currentLineEnd);
  }

  public void setWordColor(String unplayColor, String playedColor) {
    this.wordUnplayColor = unplayColor;
    this.wordPlayedColor = playedColor;
    if (textView == null) return;
    textView.setWordColors(
      parseTextColor(wordUnplayColor, DEFAULT_WORD_UNPLAY_COLOR),
      parseTextColor(wordPlayedColor, DEFAULT_TEXT_COLOR));
    textView.setWordMode(isWordByWord);
  }

  public void invalidateWordView() {
    if (textView == null) return;
    textView.requestWordInvalidate();
  }

  public void setMaxLineNum(int maxLineNum) {
    this.maxLineNum = maxLineNum;
    if (textView == null) return;
    if (!isSingleLine) textView.setMaxLines(maxLineNum);
    setLayoutParamsHeight();

    int maxY = maxHeight - layoutParams.height;
    int y = layoutParams.y;
    if (y < 0) y = 0;
    else if (y > maxY) y = maxY;
    if (layoutParams.y != y) layoutParams.y = y;

    windowManager.updateViewLayout(textView, layoutParams);

    setLyric(currentMainText, currentExtendedLyrics, currentWords, currentLineTime, currentOwnLineCount, currentLineEnd);
  }

  public void setWidth(int width) {
    if (textView == null) return;
    widthPercentage = width / 100f;
    layoutParams.width = (int)(maxWidth * widthPercentage);
    textView.setWidth(layoutParams.width);

    int maxX = maxWidth - layoutParams.width;
    int x = layoutParams.x;
    if (x < 0) x = 0;
    else if (x > maxX) x = maxX;
    if (layoutParams.x != x) layoutParams.x = x;

    windowManager.updateViewLayout(textView, layoutParams);
  }

  @Override
  public boolean onTouch(View v, MotionEvent event) {
    int maxX = maxWidth - layoutParams.width;
    int maxY = maxHeight - layoutParams.height;

    switch (event.getAction()){
      case MotionEvent.ACTION_DOWN:
        lastX = event.getRawX();
        lastY = event.getRawY();
        isMoved = false;

        preY = lastY;
        break;
      case MotionEvent.ACTION_MOVE:
        nowX = event.getRawX();
        nowY = event.getRawY();
        if (preY == 0){
          preY = nowY;
        }
        tranX = nowX - lastX;
        tranY = nowY - lastY;

        int x = layoutParams.x + (int)tranX;
        if (x < 0) x = 0;
        else if (x > maxX) x = maxX;
        int y = layoutParams.y + (int)tranY;
        if (y < 0) y = 0;
        else if (y > maxY) y = maxY;

        layoutParams.x = x;
        layoutParams.y = y;
        isMoved = true;
        windowManager.updateViewLayout(textView, layoutParams);
        lastX = nowX;
        lastY = nowY;
        break;
      case MotionEvent.ACTION_UP:

        tranY = 0;
        float percentageX = (float)layoutParams.x / (float) maxWidth * 100f;
        float percentageY = (float)layoutParams.y / (float) maxHeight * 100f;
        if (percentageX != prevViewPercentageX || percentageY != prevViewPercentageY) {
          prevViewPercentageX = percentageX / 100f;
          prevViewPercentageY = percentageY / 100f;
          sendPositionEvent(percentageX, percentageY);
        }

        if (!isMoved) {
          createLockIcon();
          showLockIcon();
        }
        break;
    }
    return true;
  }

  public void lockView() {
    isLock = true;
    if (windowManager == null || textView == null) return;
    layoutParams.flags = getLayoutParamsFlags();

    if (Build.VERSION.SDK_INT > Build.VERSION_CODES.R) {
      layoutParams.alpha = 0.8f;
    }
    textView.setBackgroundColor(Color.TRANSPARENT);
    windowManager.updateViewLayout(textView, layoutParams);
    hideLockIcon();
  }

  public void unlockView() {
    isLock = false;
    if (windowManager == null || textView == null) return;
    layoutParams.flags = getLayoutParamsFlags();

    if (Build.VERSION.SDK_INT > Build.VERSION_CODES.R) {
      layoutParams.alpha = 1.0f;
    }
    textView.setBackgroundResource(R.drawable.rounded_corner);
    windowManager.updateViewLayout(textView, layoutParams);
    hideLockIcon();
    sendLockEvent(false);
  }

  public void setColor(String unplayColor, String playedColor, String shadowColor) {
    this.unplayColor = unplayColor;
    this.playedColor = playedColor;
    this.shadowColor = shadowColor;
    if (textView == null) return;
    textView.setTextColor(parseTextColor(playedColor));
    textView.setShadowColor(parseColor(shadowColor));

  }

  public void setLyricTextPosition(String textX, String textY) {
    this.textX = textX;
    this.textY = textY;
    if (windowManager == null || textView == null) return;
    int textPositionX;
    int textPositionY;

    switch (textX) {
      case "CENTER":
        textPositionX = Gravity.CENTER_HORIZONTAL;
        break;
      case "RIGHT":
        textPositionX = Gravity.END;
        break;
      case "LEFT":
      default:
        textPositionX = Gravity.START;
        break;
    }
    switch (textY) {
      case "CENTER":
        textPositionY = Gravity.CENTER_VERTICAL;
        break;
      case "BOTTOM":
        textPositionY = Gravity.BOTTOM;
        break;
      case "TOP":
      default:
        textPositionY = Gravity.TOP;
        break;
    }
    textView.setGravity(textPositionX | textPositionY);
    windowManager.updateViewLayout(textView, layoutParams);
  }

  public void setTypeface(String path) {
    typefacePath = path == null ? "" : path;
    if (textView == null || windowManager == null) return;
    textView.setTypeface(loadTypeface());
    if (!textView.isAttachedToWindow()) return;
    try {
      windowManager.updateViewLayout(textView, layoutParams);
    } catch (Exception e) {
      Log.w("Lyric", "setTypeface updateViewLayout skipped: " + e.getMessage());
    }
  }

  private Typeface loadTypeface() {
    if (typefacePath.length() == 0) return null;
    try {
      if (typefacePath.startsWith("asset://")) {
        return Typeface.createFromAsset(reactContext.getAssets(), typefacePath.substring(8));
      }
      return Typeface.createFromFile(typefacePath);
    } catch (Exception e) {
      return null;
    }
  }

  public void setAlpha(float alpha) {
    this.alpha = alpha;
    if (textView == null) return;
    textView.setAlpha(alpha);
  }

  public void setSingleLine(boolean isSingleLine) {
    this.isSingleLine = isSingleLine;
    if (textView == null) return;
    windowManager.removeView(textView);
    createTextView();
    textView.setWidth(layoutParams.width);
    textView.setHeight(layoutParams.height);
    windowManager.addView(textView, layoutParams);

    if (isLock) lockView();
    else unlockView();

    setLyric(currentMainText, currentExtendedLyrics, currentWords, currentLineTime, currentOwnLineCount, currentLineEnd);
  }

  public void setShowToggleAnima(boolean showToggleAnima) {
    isShowToggleAnima = showToggleAnima;
    if (textView == null) return;
    textView.setShowAnima(showToggleAnima);
  }

  public void setTextSize(float size) {
    this.textSize = size;
    if (windowManager == null || textView == null) return;
    textView.setTextSize(size);
    setLayoutParamsHeight();
    windowManager.updateViewLayout(textView, layoutParams);
  }

  public void destroyView() {
    if (textView == null || windowManager == null) return;
    windowManager.removeView(textView);
    textView = null;
    hideLockIcon();
    lockIcon = null;
    removeOrientationEvent();
  }

  public void destroy() {
    destroyView();
    windowManager = null;
    layoutParams = null;
  }
}
