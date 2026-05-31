import { createSlice, PayloadAction } from '@reduxjs/toolkit';

type RaveState = {
  availableModels: string[];
  selectedModel: string;
  isProcessing: boolean;
  transformedAudioUri: string | null;
};

const initialState: RaveState = {
  availableModels: [],
  selectedModel: '',
  isProcessing: false,
  transformedAudioUri: null,
};

const raveSlice = createSlice({
  name: 'rave',
  initialState,
  reducers: {
    setAvailableModels(state, action: PayloadAction<string[]>) {
      state.availableModels = action.payload;
    },
    setSelectedModel(state, action: PayloadAction<string>) {
      state.selectedModel = action.payload;
    },
    setIsProcessing(state, action: PayloadAction<boolean>) {
      state.isProcessing = action.payload;
    },
    setTransformedAudioUri(state, action: PayloadAction<string | null>) {
      state.transformedAudioUri = action.payload;
    },
    reset(state) {
      state.availableModels = [];
      state.selectedModel = '';
      state.isProcessing = false;
      state.transformedAudioUri = null;
    },
  },
});

export const {
  setAvailableModels,
  setSelectedModel,
  setIsProcessing,
  setTransformedAudioUri,
  reset,
} = raveSlice.actions;
export default raveSlice.reducer;
