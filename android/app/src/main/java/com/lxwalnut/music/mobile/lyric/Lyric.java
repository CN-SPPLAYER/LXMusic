package com.lxwalnut.music.mobile.lyric;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Bundle;
import android.util.Log;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.WritableMap;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Objects;

public class Lyric extends LyricPlayer {
  private static final int MAX_DESKTOP_LINES = 8;

  LyricView lyricView = null;
  LyricEvent lyricEvent = null;
  ReactApplicationContext reactAppContext;

  boolean isRunPlayer = false;

  int lastLine = 0;
  List lines = new ArrayList();
  boolean isShowTranslation;
  boolean isShowRoma;
  boolean isShowLyricView = false;
  boolean isSendLyricTextEvent = false;
  boolean isScreenOff = false;
  String lyricText = "";
  String translationText = "";
  String romaLyricText = "";
  String wordLyricText = "";
  HashMap<Integer, ArrayList<WordInfo>> wordLines = new HashMap<>();

  Lyric(ReactApplicationContext reactContext, boolean isShowTranslation, boolean isShowRoma, float playbackRate) {
    this.reactAppContext = reactContext;
    this.isShowTranslation = isShowTranslation;
    this.isShowRoma = isShowRoma;
    this.playbackRate = playbackRate;
    registerScreenBroadcastReceiver();

  }

  private void registerScreenBroadcastReceiver() {
    final IntentFilter theFilter = new IntentFilter();

    theFilter.addAction(Intent.ACTION_SCREEN_ON);
    theFilter.addAction(Intent.ACTION_SCREEN_OFF);

    BroadcastReceiver screenOnOffReceiver = new BroadcastReceiver() {
      @Override
      public void onReceive(Context context, Intent intent) {
        String strAction = intent.getAction();

        switch (Objects.requireNonNull(strAction)) {
          case Intent.ACTION_SCREEN_OFF:
            Log.d("Lyric", "ACTION_SCREEN_OFF");
            handleScreenOff();
            break;
          case Intent.ACTION_SCREEN_ON:
            Log.d("Lyric", "ACTION_SCREEN_ON");
            handleScreenOn();
            break;
        }
      }
    };

    reactAppContext.registerReceiver(screenOnOffReceiver, theFilter);
  }

  private boolean isDisableAutoPause() {
    return !isRunPlayer || isSendLyricTextEvent;
  }
  private void handleScreenOff() {
    isScreenOff = true;
    if (isDisableAutoPause()) return;
    setTempPause(true);
  }

  private void handleScreenOn() {
    isScreenOff = false;
    if (isDisableAutoPause()) return;
    if (lyricView == null) lyricView = new LyricView(reactAppContext, lyricEvent, this);
    lyricView.runOnUiThread(() -> {
      handleGetCurrentLyric(lastLine);
      setTempPause(false);
      lyricView.invalidateWordView();
    });
  }

  private void pausePlayer() {
    if (!isRunPlayer || isShowLyricView || isSendLyricTextEvent) return;
    isRunPlayer = false;
    this.pause();
  }

  private int desktopOwnLineCount = 0;

  private void setCurrentLyric(String lyric, ArrayList<String> extendedLyrics, ArrayList<String> desktopLyrics,
                               ArrayList<WordInfo> words, int lineTime, int ownLineCount, int lineEnd) {
    if (isShowLyricView && !isScreenOff && lyricView != null) {
      lyricView.setLyric(lyric, desktopLyrics, words, lineTime, ownLineCount, lineEnd);
    }
    if (isSendLyricTextEvent) {
      WritableMap params = Arguments.createMap();
      params.putString("text", lyric);
      params.putArray("extendedLyrics", Arguments.makeNativeArray(extendedLyrics));
      lyricEvent.sendEvent(lyricEvent.LYRIC_Line_PLAY, params);
    }
  }
  private void handleGetCurrentLyric(int lineNum) {
    lastLine = lineNum;
    if (lineNum >= 0 && lineNum < lines.size()) {
      HashMap line = (HashMap) lines.get(lineNum);
      if (line != null) {
        ArrayList<String> extendedLyrics = (ArrayList<String>) line.get("extendedLyrics");
        String text = (String) line.get("text");
        int lineTime = ((Integer) line.get("time")).intValue();
        ArrayList<WordInfo> words = WordLyricParser.fitToText(wordLines.get(lineTime), text);
        ArrayList<String> desktopLyrics = buildDesktopLyrics(lineNum);
        int lineEnd = lineTime + 4000;
        if (lineNum + 1 < lines.size()) {
          HashMap nextLine = (HashMap) lines.get(lineNum + 1);
          if (nextLine != null && nextLine.get("time") instanceof Integer) {
            lineEnd = (Integer) nextLine.get("time");
          }
        }
        setCurrentLyric(text, extendedLyrics, desktopLyrics, words, lineTime, desktopOwnLineCount, lineEnd);
        return;
      }
    }
    setCurrentLyric("", new ArrayList<>(0), new ArrayList<>(0), null, 0, 0, 0);
  }

  private ArrayList<String> buildDesktopLyrics(int lineNum) {
    ArrayList<String> result = new ArrayList<>(MAX_DESKTOP_LINES);
    desktopOwnLineCount = 0;
    HashMap line = (HashMap) lines.get(lineNum);
    if (line != null && isShowTranslation) {
      String translation = (String) line.get("translation");
      if (translation != null && translation.length() > 0) {
        result.add(translation);
        desktopOwnLineCount = 1;
      }
    }
    for (int i = lineNum + 1; i < lines.size() && result.size() < MAX_DESKTOP_LINES; i++) {
      HashMap next = (HashMap) lines.get(i);
      if (next == null) continue;
      String text = (String) next.get("text");
      if (text != null && text.length() > 0 && result.size() < MAX_DESKTOP_LINES) result.add(text);
      if (!isShowTranslation) continue;
      String translation = (String) next.get("translation");
      if (translation != null && translation.length() > 0 && result.size() < MAX_DESKTOP_LINES) {
        result.add(translation);
      }
    }
    return result;
  }

  public void setSendLyricTextEvent(boolean isSend) {
    if (isSendLyricTextEvent == isSend) return;
    isSendLyricTextEvent = isSend;
    if (isSend) {
      if (lyricEvent == null) lyricEvent = new LyricEvent(reactAppContext);
      isRunPlayer = true;
    } else {
      pausePlayer();
    }
  }

  public void showDesktopLyric(Bundle options, Promise promise) {
    if (lyricEvent == null) lyricEvent = new LyricEvent(reactAppContext);
    if (lyricView == null) lyricView = new LyricView(reactAppContext, lyricEvent, this);
    try {
      lyricView.showLyricView(options);
    } catch (Exception e) {
      isShowLyricView = false;
      promise.reject(e);
      Log.e("Lyric", e.getMessage());
      return;
    }
    isShowLyricView = true;
    isRunPlayer = true;
    promise.resolve(null);
  }

  public void hideDesktopLyric() {
    if (!isShowLyricView) return;
    isShowLyricView = false;
    pausePlayer();
    if (lyricView != null) {
      lyricView.destroy();
      lyricView = null;
    }
  }

  private void refreshLyric() {
    if (!isRunPlayer) return;
    ArrayList<String> extendedLyrics = new ArrayList<>(2);
    translationIndex = -1;
    if (isShowTranslation && !"".equals(translationText)) {
      translationIndex = extendedLyrics.size();
      extendedLyrics.add(translationText);
    }
    if (isShowRoma && !"".equals(romaLyricText)) extendedLyrics.add(romaLyricText);
    super.setLyric(lyricText, extendedLyrics);
  }

  public void setLyric(String lyric, String translation, String romaLyric, String wordLyric) {
    lyricText = lyric;
    translationText = translation;
    romaLyricText = romaLyric;
    wordLyricText = wordLyric == null ? "" : wordLyric;
    wordLines = WordLyricParser.parse(wordLyricText);
    refreshLyric();
  }

  @Override
  public void onSetLyric(List lines) {
    this.lines = lines;
    handleGetCurrentLyric(-1);

  }

  @Override
  public void onPlay(int lineNum) {
    handleGetCurrentLyric(lineNum);

  }

  public void pauseLyric() {
    pause();
    if (!isRunPlayer) return;
    handleGetCurrentLyric(-1);
  }

  @Override
  public void play(int curTime) {
    super.play(curTime);
    if (lyricView != null) lyricView.invalidateWordView();
  }

  @Override
  public void pause() {
    super.pause();
    if (lyricView != null) lyricView.invalidateWordView();
  }

  @Override
  public void syncTime(int timeMs) {
    super.syncTime(timeMs);
    if (lyricView != null) lyricView.invalidateWordView();
  }

  public void lockLyric() {
    if (lyricView == null) return;
    lyricView.lockView();
  }

  public void unlockLyric() {
    if (lyricView == null) return;
    lyricView.unlockView();
  }

  public void setMaxLineNum(int maxLineNum) {
    if (lyricView == null) return;
    lyricView.setMaxLineNum(maxLineNum);
  }

  public void setWidth(int width) {
    if (lyricView == null) return;
    lyricView.setWidth(width);
  }

  public void setSingleLine(boolean singleLine) {
    if (lyricView == null) return;
    lyricView.setSingleLine(singleLine);
  }

  public void setShowToggleAnima(boolean showToggleAnima) {
    if (lyricView == null) return;
    lyricView.setShowToggleAnima(showToggleAnima);
  }

  public void setWordByWord(boolean isWordByWord) {
    if (lyricView == null) return;
    lyricView.setWordByWord(isWordByWord);
  }

  public void setWordColor(String unplayColor, String playedColor) {
    if (lyricView == null) return;
    lyricView.setWordColor(unplayColor, playedColor);
  }

  public void toggleTranslation(boolean isShowTranslation) {
    this.isShowTranslation = isShowTranslation;
    refreshLyric();
  }

  public void toggleRoma(boolean isShowRoma) {
    this.isShowRoma = isShowRoma;
    refreshLyric();
  }

  public void setPlayedColor(String unplayColor, String playedColor, String shadowColor) {
    if (lyricView == null) return;
    lyricView.setColor(unplayColor, playedColor, shadowColor);
  }

  public void setAlpha(float alpha) {
    if (lyricView == null) return;
    lyricView.setAlpha(alpha);
  }

  public void setTextSize(float size) {
    if (lyricView == null) return;
    lyricView.setTextSize(size);
  }

  public void setLyricTextPosition(String positionX, String positionY) {
    if (lyricView == null) return;
    lyricView.setLyricTextPosition(positionX, positionY);
  }

  public void setTypeface(String path) {
    if (lyricView != null) lyricView.setTypeface(path);
  }
}
