import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import { Audio } from 'expo-av';
import Ionicons from '@expo/vector-icons/Ionicons';

import { RootState } from '../store';
import { addRecording, removeRecording } from '../store/slices/recordingsSlice';
import { copyAudioToPersistentStorage, deleteLocalFile } from '../services/fileService';

type PlaybackState = {
  uri: string | null;
  playing: boolean;
};

export default function RecordScreen() {
  const dispatch = useDispatch();
  const recordings = useSelector((state: RootState) => state.recordings.items);

  const recordingRef = useRef<Audio.Recording | null>(null);
  const playbackRef = useRef<Audio.Sound | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [currentRecordingUri, setCurrentRecordingUri] = useState<string | null>(null);
  const [recordingName, setRecordingName] = useState('');
  const [recordingStatus, setRecordingStatus] = useState<string>('');
  const [playback, setPlayback] = useState<PlaybackState>({ uri: null, playing: false });

  const currentRecordingLabel = useMemo(() => {
    if (!currentRecordingUri) {
      return 'Aucun enregistrement actif';
    }

    return isRecording ? 'Enregistrement en cours...' : 'Enregistrement prêt à être écouté';
  }, [currentRecordingUri, isRecording]);

  useEffect(() => {
    return () => {
      void cleanupAudio();
    };
  }, []);

  const cleanupAudio = async () => {
    if (recordingRef.current) {
      try {
        await recordingRef.current.stopAndUnloadAsync();
      } catch {
        // Ignore cleanup errors.
      }
      recordingRef.current = null;
    }

    if (playbackRef.current) {
      try {
        await playbackRef.current.unloadAsync();
      } catch {
        // Ignore cleanup errors.
      }
      playbackRef.current = null;
    }
  };

  const requestPermissionsAndPrepare = async () => {
    const permission = await Audio.requestPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission requise', 'La permission micro est nécessaire pour enregistrer.');
      return false;
    }

    await Audio.setAudioModeAsync({
      allowsRecordingIOS: true,
      playsInSilentModeIOS: true,
      shouldDuckAndroid: true,
      staysActiveInBackground: false,
    });

    return true;
  };

  const unloadPlayback = async () => {
    if (playbackRef.current) {
      try {
        await playbackRef.current.unloadAsync();
      } catch {
        // Ignore cleanup errors.
      }
      playbackRef.current = null;
    }
    setPlayback({ uri: null, playing: false });
  };

  const startRecording = async () => {
    const ready = await requestPermissionsAndPrepare();
    if (!ready) {
      return;
    }

    await unloadPlayback();

    const recording = new Audio.Recording();
    await recording.prepareToRecordAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
    await recording.startAsync();

    recordingRef.current = recording;
    setCurrentRecordingUri(null);
    setIsRecording(true);
    setRecordingStatus('Enregistrement démarré');
  };

  const stopRecording = async () => {
    const recording = recordingRef.current;
    if (!recording || !isRecording) {
      return;
    }

    await recording.stopAndUnloadAsync();
    const uri = recording.getURI();

    recordingRef.current = null;
    setIsRecording(false);
    setCurrentRecordingUri(uri ?? null);
    setRecordingStatus(uri ? 'Enregistrement prêt' : 'Aucun fichier audio récupéré');
  };

  const playOrPauseUri = async (uri: string) => {
    if (!uri) {
      return;
    }

    const sameUri = playback.uri === uri && playbackRef.current;
    if (sameUri) {
      const status = await playbackRef.current!.getStatusAsync();
      if (status.isLoaded && status.isPlaying) {
        await playbackRef.current!.pauseAsync();
        setPlayback({ uri, playing: false });
        return;
      }

      if (status.isLoaded) {
        await playbackRef.current!.playAsync();
        setPlayback({ uri, playing: true });
        return;
      }
    }

    await unloadPlayback();

    const { sound } = await Audio.Sound.createAsync({ uri });
    playbackRef.current = sound;
    setPlayback({ uri, playing: true });
    await sound.playAsync();

    sound.setOnPlaybackStatusUpdate((status) => {
      if (!status.isLoaded || playbackRef.current !== sound) {
        return;
      }

      if (status.didJustFinish) {
        setPlayback({ uri, playing: false });
      } else {
        setPlayback({ uri, playing: status.isPlaying });
      }
    });
  };

  const handleSaveRecording = async () => {
    if (!currentRecordingUri) {
      Alert.alert('Aucun enregistrement', 'Enregistrez un audio avant de le sauvegarder.');
      return;
    }

    const trimmedName = recordingName.trim();
    if (!trimmedName) {
      Alert.alert('Nom requis', 'Donnez un nom à l’enregistrement.');
      return;
    }

    try {
      const persistentUri = await copyAudioToPersistentStorage(currentRecordingUri, trimmedName);
      const id = `${Date.now()}_${Math.random().toString(16).slice(2)}`;
      dispatch(
        addRecording({
          id,
          name: trimmedName,
          uri: persistentUri,
          date: new Date().toISOString(),
        })
      );
      setRecordingName('');
      setRecordingStatus('Enregistrement sauvegardé');
      Alert.alert('Sauvegardé', 'L’enregistrement a été ajouté à la bibliothèque.');
    } catch (error: any) {
      Alert.alert('Erreur', error?.message || 'Impossible de sauvegarder le fichier.');
    }
  };

  const handleDeleteRecording = async (id: string, uri: string) => {
    try {
      if (playback.uri === uri) {
        await unloadPlayback();
      }
      await deleteLocalFile(uri);
      dispatch(removeRecording(id));
      setRecordingStatus('Enregistrement supprimé');
    } catch (error: any) {
      Alert.alert('Erreur', error?.message || 'Impossible de supprimer le fichier.');
    }
  };

  const renderRecordingItem = ({ item }: { item: { id: string; name: string; uri: string; date: string } }) => {
    const playing = playback.uri === item.uri && playback.playing;

    return (
      <View style={styles.card}>
        <View style={styles.cardText}>
          <Text style={styles.recordingName}>{item.name}</Text>
          <Text style={styles.recordingMeta}>{new Date(item.date).toLocaleString()}</Text>
        </View>

        <View style={styles.cardActions}>
          <Pressable style={styles.iconButton} onPress={() => void playOrPauseUri(item.uri)}>
            <Ionicons name={playing ? 'pause' : 'play'} size={20} color="#1f2937" />
          </Pressable>
          <Pressable style={styles.iconButton} onPress={() => void handleDeleteRecording(item.id, item.uri)}>
            <Ionicons name="trash" size={20} color="#b91c1c" />
          </Pressable>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.select({ ios: 'padding', android: undefined })}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Enregistreur Audio</Text>
          <Text style={styles.subtitle}>{currentRecordingLabel}</Text>
        </View>

        <View style={styles.controls}>
          <Pressable
            style={[styles.controlButton, isRecording && styles.controlButtonDisabled]}
            onPress={() => void startRecording()}
            disabled={isRecording}
          >
            <Ionicons name="mic" size={20} color="#fff" />
            <Text style={styles.controlLabel}>Start</Text>
          </Pressable>

          <Pressable
            style={[styles.controlButton, !isRecording && styles.controlButtonDisabled]}
            onPress={() => void stopRecording()}
            disabled={!isRecording}
          >
            <Ionicons name="square" size={20} color="#fff" />
            <Text style={styles.controlLabel}>Stop</Text>
          </Pressable>

          <Pressable
            style={[styles.controlButton, !currentRecordingUri && styles.controlButtonDisabled]}
            onPress={() => void playOrPauseUri(currentRecordingUri || '')}
            disabled={!currentRecordingUri}
          >
            <Ionicons name={playback.uri === currentRecordingUri && playback.playing ? 'pause' : 'play'} size={20} color="#fff" />
            <Text style={styles.controlLabel}>Play/Pause</Text>
          </Pressable>
        </View>

        <View style={styles.saveBlock}>
          <TextInput
            style={styles.input}
            placeholder="Nom de l'enregistrement"
            value={recordingName}
            onChangeText={setRecordingName}
          />

          <Pressable style={styles.saveButton} onPress={() => void handleSaveRecording()}>
            <Ionicons name="save" size={18} color="#fff" />
            <Text style={styles.saveLabel}>Sauvegarder</Text>
          </Pressable>

          {!!recordingStatus && <Text style={styles.statusText}>{recordingStatus}</Text>}
        </View>

        <Text style={styles.listTitle}>Enregistrements sauvegardés</Text>
        <FlatList
          data={recordings}
          keyExtractor={(item) => item.id}
          renderItem={renderRecordingItem}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={<Text style={styles.emptyText}>Aucun enregistrement pour le moment.</Text>}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
    paddingHorizontal: 16,
    paddingTop: 20,
  },
  header: {
    marginBottom: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#0f172a',
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 6,
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
  },
  controls: {
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  controlButton: {
    flex: 1,
    backgroundColor: '#2563eb',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlButtonDisabled: {
    opacity: 0.45,
  },
  controlLabel: {
    marginTop: 4,
    color: '#fff',
    fontWeight: '600',
    fontSize: 12,
  },
  saveBlock: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
    backgroundColor: '#fff',
  },
  saveButton: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#16a34a',
    borderRadius: 12,
    paddingVertical: 12,
  },
  saveLabel: {
    color: '#fff',
    fontWeight: '700',
  },
  statusText: {
    marginTop: 10,
    color: '#334155',
    textAlign: 'center',
  },
  listTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 10,
  },
  listContent: {
    paddingBottom: 24,
  },
  emptyText: {
    textAlign: 'center',
    color: '#64748b',
    marginTop: 24,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 14,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardText: {
    flex: 1,
    paddingRight: 12,
  },
  recordingName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
  },
  recordingMeta: {
    marginTop: 4,
    fontSize: 12,
    color: '#64748b',
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
