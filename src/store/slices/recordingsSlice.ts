import { createSlice, PayloadAction } from '@reduxjs/toolkit';

type Recording = {
  id: string;
  name: string;
  uri: string;
  date: string;
};

type RecordingsState = {
  items: Recording[];
};

const initialState: RecordingsState = {
  items: [],
};

const recordingsSlice = createSlice({
  name: 'recordings',
  initialState,
  reducers: {
    addRecording(state, action: PayloadAction<Recording>) {
      state.items.unshift(action.payload);
    },
    removeRecording(state, action: PayloadAction<string>) {
      state.items = state.items.filter((r) => r.id !== action.payload);
    },
    setRecordings(state, action: PayloadAction<Recording[]>) {
      state.items = action.payload;
    },
  },
});

export const { addRecording, removeRecording, setRecordings } = recordingsSlice.actions;
export default recordingsSlice.reducer;
