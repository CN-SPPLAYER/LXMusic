import { useEffect, useState, useRef } from 'react'
import TrackPlayer, { State, Event } from 'react-native-track-player'

const usePlaybackState = () => {
  const [state, setState] = useState(State.None)

  useEffect(() => {
    async function setPlayerState() {
      const playerState = await TrackPlayer.getState()
      setState(playerState)
    }

    void setPlayerState()

    const sub = TrackPlayer.addEventListener(Event.PlaybackState, (data) => {
      setState(data.state as State)
    })

    return () => {
      sub.remove()
    }
  }, [])

  return state
}

const pollTrackPlayerStates = [State.Playing, State.Buffering] as const
export function useProgress(updateInterval: number) {
  const [state, setState] = useState({ position: 0, duration: 0, buffered: 0 })
  const playerState = usePlaybackState()
  const stateRef = useRef(state)
  const isUnmountedRef = useRef(true)
  useEffect(() => {
    isUnmountedRef.current = false
    return () => {
      isUnmountedRef.current = true
    }
  }, [])

  const getProgress = async () => {
    const [position, duration, buffered] = await Promise.all([
      TrackPlayer.getPosition(),
      TrackPlayer.getDuration(),
      TrackPlayer.getBufferedPosition(),
    ])
    if (isUnmountedRef.current) return

    if (
      position === stateRef.current.position &&
      duration === stateRef.current.duration &&
      buffered === stateRef.current.buffered
    )
      return

    const state = { position, duration, buffered }
    stateRef.current = state
    setState(state)
  }

  useEffect(() => {
    if (!pollTrackPlayerStates.includes(playerState)) return

    void getProgress()

    const poll = setInterval(getProgress, updateInterval || 1000)
    return () => {
      clearInterval(poll)
    }
  }, [playerState, updateInterval])

  return state
}

export function useBufferProgress() {
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    let isUnmounted = false
    let preBuffered = 0
    let duration = 0
    let interval: NodeJS.Timer | null = null

    const clearItv = () => {
      if (!interval) return
      clearInterval(interval)
      interval = null
    }
    const updateBuffer = async () => {
      const buffered = await (duration
        ? TrackPlayer.getBufferedPosition()
        : Promise.all([TrackPlayer.getBufferedPosition(), TrackPlayer.getDuration()]).then(
            ([buffered, _duration]) => {
              duration = _duration
              return buffered
            }
          ))
      if (buffered > 0 && buffered == duration) clearItv()
      if (buffered == preBuffered || isUnmounted) return
      preBuffered = buffered
      setProgress(duration ? buffered / duration : 0)
    }

    const sub = TrackPlayer.addEventListener(Event.PlaybackState, (data) => {
      switch (data.state) {
        case State.None:
          setProgress(0)
          break
        case State.Buffering:
          clearItv()
          duration = 0
          interval = setInterval(updateBuffer, 1000)
          void updateBuffer()
          break
      }
    })

    const subTrack = TrackPlayer.addEventListener(Event.PlaybackTrackChanged, () => {
      clearItv()
      duration = 0
      preBuffered = 0
      setProgress(0)
      void updateBuffer()
      void TrackPlayer.getState().then((state) => {
        if (isUnmounted) return
        if (state !== State.Playing && state !== State.Buffering) return
        clearItv()
        interval = setInterval(updateBuffer, 1000)
      })
    })

    void updateBuffer()
    void TrackPlayer.getState().then((state) => {
      if (state == State.Buffering) interval = setInterval(updateBuffer, 1000)
    })
    return () => {
      isUnmounted = true
      sub.remove()
      subTrack.remove()
      clearItv()
    }
  }, [])

  return progress
}
