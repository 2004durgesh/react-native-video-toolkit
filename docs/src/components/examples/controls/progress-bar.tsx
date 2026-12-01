'use client';
import React, { useEffect } from 'react';
import { ProgressBar, useVideo } from 'react-native-video-toolkit';

export const ProgressBarUsageExample = () => {
  const { dispatch } = useVideo();

  // No video plays here, so give the bar a duration to scale to: 5 minutes
  useEffect(() => {
    dispatch({ type: 'SET_DURATION', payload: 300 });
  }, [dispatch]);
  return <ProgressBar />;
};
