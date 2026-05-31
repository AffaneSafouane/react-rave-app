import { createSlice, PayloadAction } from '@reduxjs/toolkit';

type ServerState = {
  host: string;
  port: string;
  connected: boolean;
};

const initialState: ServerState = {
  host: '',
  port: '',
  connected: false,
};

const serverSlice = createSlice({
  name: 'server',
  initialState,
  reducers: {
    setServer(state, action: PayloadAction<{ host: string; port: string }>) {
      state.host = action.payload.host;
      state.port = action.payload.port;
    },
    setConnected(state, action: PayloadAction<boolean>) {
      state.connected = action.payload;
    },
  },
});

export const { setServer, setConnected } = serverSlice.actions;
export default serverSlice.reducer;
