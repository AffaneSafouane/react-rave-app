import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import { TabBar, TabView } from 'react-native-tab-view';
import { Audio } from 'expo-av';
import { Asset } from 'expo-asset';
import * as DocumentPicker from 'expo-document-picker';

import { RootState } from '../store';
import {
  setAvailableModels,
  setIsProcessing,
  setSelectedModel,
  setTransformedAudioUri,
} from '../store/slices/raveSlice';
import {
  downloadAudio,
  getDownloadStatus,
  fetchModels,
  selectServerModel,
  uploadAudio,
} from '../services/api';

type PlaybackState = {
  uri: string | null;
  playing: boolean;
};

type Route = {
  key: 'default' | 'recordings' | 'files';
  title: string;
};

const ROUTES: Route[] = [
  { key: 'default', title: 'Défaut' },
  { key: 'recordings', title: 'Enregistrements' },
  { key: 'files', title: 'Fichiers' },
];

async function delay(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForDownloadReady(ip: string, port: string, maxAttempts = 30) {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const status = await getDownloadStatus(ip, port);

    if (status.ok && status.status === 200) {
      return true;
    }

    if (status.status === 202) {
      await delay(1000);
      continue;
    }

    if (!status.ok && attempt < maxAttempts - 1) {
      await delay(1000);
      continue;
    }

    throw new Error(status.error || status.text || `Unexpected download status ${status.status ?? 'unknown'}`);
  }

  throw new Error('Timed out waiting for the transformed audio to be ready');
}

export default function RaveScreen() {
  const layout = useWindowDimensions();
  const dispatch = useDispatch();

  const server = useSelector((state: RootState) => state.server);
  const recordings = useSelector((state: RootState) => state.recordings.items);
  const availableModels = useSelector((state: RootState) => state.rave.availableModels ?? []);
  const selectedModel = useSelector((state: RootState) => state.rave.selectedModel);
  const isProcessing = useSelector((state: RootState) => state.rave.isProcessing);
  const transformedAudioUri = useSelector((state: RootState) => state.rave.transformedAudioUri);

  const originalSoundRef = useRef<Audio.Sound | null>(null);
  const transformedSoundRef = useRef<Audio.Sound | null>(null);
  const transformedAudioCacheRef = useRef<Map<string, string>>(new Map());

  const [tabIndex, setTabIndex] = useState(0);
  const [selectedAudioUri, setSelectedAudioUri] = useState<string | null>(null);
  const [selectedAudioName, setSelectedAudioName] = useState<string | null>(null);
  const [isLoadingDefault, setIsLoadingDefault] = useState(false);
  const [originalPlayback, setOriginalPlayback] = useState<PlaybackState>({ uri: null, playing: false });
  const [transformedPlayback, setTransformedPlayback] = useState<PlaybackState>({ uri: null, playing: false });

  useEffect(() => {
    return () => {
      void cleanupSound(originalSoundRef);
      void cleanupSound(transformedSoundRef);
    };
  }, []);

  useEffect(() => {
    void cleanupSound(originalSoundRef, setOriginalPlayback);
    void cleanupSound(transformedSoundRef, setTransformedPlayback);
    setOriginalPlayback({ uri: null, playing: false });
    setTransformedPlayback({ uri: null, playing: false });
    dispatch(setTransformedAudioUri(null));
  }, [selectedAudioUri, dispatch]);

  useEffect(() => {
    void cleanupSound(transformedSoundRef, setTransformedPlayback);
    setTransformedPlayback({ uri: null, playing: false });
  }, [selectedModel]);

  useEffect(() => {
    if (!selectedAudioUri || !selectedModel) {
      dispatch(setTransformedAudioUri(null));
      return;
    }

    const cachedUri = getCachedAudio(selectedAudioUri, selectedModel);
    if (cachedUri) {
      dispatch(setTransformedAudioUri(cachedUri));
    }
  }, [selectedAudioUri, selectedModel, dispatch]);

  useEffect(() => {
    const loadModels = async () => {
      if (!server.host || !server.port) {
        dispatch(setAvailableModels([]));
        return;
      }

      try {
        const models = await fetchModels(server.host, server.port);
        dispatch(setAvailableModels(models));

        if (selectedModel && !models.includes(selectedModel)) {
          dispatch(setSelectedModel(''));
        }
      } catch (error: any) {
        dispatch(setAvailableModels([]));
        Alert.alert('Modèles', error?.message || 'Impossible de charger les modèles disponibles.');
      }
    };

    void loadModels();
  }, [server.host, server.port, dispatch]);

  useEffect(() => {
    void cleanupSound(transformedSoundRef, setTransformedPlayback);
    setTransformedPlayback({ uri: null, playing: false });
  }, [transformedAudioUri]);

  const currentSelectionLabel = useMemo(() => {
    return selectedAudioName || 'Aucune source sélectionnée';
  }, [selectedAudioName]);

  const canTransfer = Boolean(selectedAudioUri && selectedModel && !isProcessing);

  const cleanupSound = async (
    ref: React.MutableRefObject<Audio.Sound | null>,
    setState?: React.Dispatch<React.SetStateAction<PlaybackState>>
  ) => {
    const sound = ref.current;

    if (!sound) {
      if (setState) {
        setState((currentState) => ({ ...currentState, playing: false }));
      }
      return;
    }

    try {
      await sound.stopAsync();
    } catch {
      // Ignore cleanup errors.
    }

    try {
      await sound.unloadAsync();
    } catch {
      // Ignore cleanup errors.
    }

    ref.current = null;

    if (setState) {
      setState((currentState) => ({ ...currentState, playing: false }));
    }
  };

  const getCachedAudio = (sourceUri: string, modelName: string) => {
    const cacheKey = `${sourceUri}_${modelName}`;
    return transformedAudioCacheRef.current.get(cacheKey) ?? null;
  };

  const setCachedAudio = (sourceUri: string, modelName: string, audioUri: string) => {
    const cacheKey = `${sourceUri}_${modelName}`;
    transformedAudioCacheRef.current.set(cacheKey, audioUri);
  };

  const setSelectedSource = (uri: string, name: string) => {
    setSelectedAudioUri(uri);
    setSelectedAudioName(name);
    dispatch(setTransformedAudioUri(null));
  };

  const handleLoadDefaultAudio = async () => {
    setIsLoadingDefault(true);
    try {
      const asset = Asset.fromModule(require('../../assets/audio.wav'));
      await asset.downloadAsync();
      const uri = asset.localUri ?? asset.uri;
      setSelectedSource(uri, 'audio.wav');
      setTabIndex(0);
    } catch (error: any) {
      Alert.alert('Audio par défaut', error?.message || 'Impossible de charger le fichier audio bundlé.');
    } finally {
      setIsLoadingDefault(false);
    }
  };

  const handleSelectRecording = (uri: string, name: string) => {
    setSelectedSource(uri, name);
  };

  const handlePickFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'audio/*',
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (result.canceled || !result.assets?.length) {
        return;
      }

      const asset = result.assets[0];
      setSelectedSource(asset.uri, asset.name || 'Fichier audio');
      setTabIndex(2);
    } catch (error: any) {
      Alert.alert('Fichier audio', error?.message || 'Impossible d’ouvrir le sélecteur de fichiers.');
    }
  };

  const playOrPause = async (
    uri: string | null,
    ref: React.MutableRefObject<Audio.Sound | null>,
    setState: React.Dispatch<React.SetStateAction<PlaybackState>>
  ) => {
    if (!uri) {
      return;
    }

    const sound = ref.current;
    if (sound) {
      const status = await sound.getStatusAsync();
      if (status.isLoaded && status.isPlaying) {
        await sound.pauseAsync();
        setState({ uri, playing: false });
        return;
      }

      if (status.isLoaded) {
        await sound.playAsync();
        setState({ uri, playing: true });
        return;
      }
    }

    await cleanupSound(ref, setState);

    const { sound: newSound } = await Audio.Sound.createAsync({ uri });
    ref.current = newSound;
    setState({ uri, playing: true });

    newSound.setOnPlaybackStatusUpdate((status) => {
      if (!status.isLoaded || ref.current !== newSound) {
        return;
      }

      setState({
        uri,
        playing: status.isPlaying,
      });

      if (status.didJustFinish) {
        void (async () => {
          try {
            await newSound.stopAsync();
            await newSound.setPositionAsync(0);
          } catch {
            // Ignore playback reset errors.
          }

          setState({ uri, playing: false });
        })();
      }
    });

    await newSound.playAsync();
  };

  const handleTransfer = async () => {
    if (!selectedAudioUri || !selectedModel || !server.host || !server.port) {
      return;
    }

    dispatch(setIsProcessing(true));
    try {
      const uploadResult = await uploadAudio(server.host, server.port, selectedAudioUri);
      if (!uploadResult.ok) {
        throw new Error(uploadResult.error || 'Upload failed');
      }

      await waitForDownloadReady(server.host, server.port);

      const downloadedUri = await downloadAudio(server.host, server.port);

      setCachedAudio(selectedAudioUri, selectedModel, downloadedUri);

      dispatch(setTransformedAudioUri(downloadedUri));
    } catch (error: any) {
      Alert.alert('Transfert', error?.message || 'Le transfert du timbre a échoué.');
    } finally {
      dispatch(setIsProcessing(false));
    }
  };

  const renderSourceModels = () => {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.modelStrip}>
        {availableModels.length > 0 ? (
          availableModels.map((model) => {
            const isActive = selectedModel === model;

            return (
              <Pressable
                key={model}
                style={[styles.modelChip, isActive && styles.modelChipActive]}
                onPress={async () => {
                  if (!server.host || !server.port) {
                    Alert.alert('Serveur', 'Configure d’abord le serveur sur l’onglet Home.');
                    return;
                  }

                  try {
                    const result = await selectServerModel(server.host, server.port, model);
                    if (!result.ok) {
                      throw new Error(result.error || 'Unable to select model');
                    }
                    dispatch(setSelectedModel(model));
                  } catch (error: any) {
                    Alert.alert('Modèle', error?.message || 'Impossible de sélectionner ce modèle.');
                  }
                }}
              >
                <Text style={[styles.modelChipText, isActive && styles.modelChipTextActive]}>{model}</Text>
              </Pressable>
            );
          })
        ) : (
          <Text style={styles.modelEmptyText}>Aucun modèle disponible.</Text>
        )}
      </ScrollView>
    );
  };

  const DefaultRoute = () => (
    <View style={styles.scene}>
      <Text style={styles.sceneTitle}>Défaut</Text>
      <Text style={styles.sceneText}>
        Charge le fichier bundlé `assets/audio.wav` pour tester le flux audio par défaut.
      </Text>
      <Pressable style={styles.sceneButton} onPress={() => void handleLoadDefaultAudio()}>
        <Text style={styles.sceneButtonLabel}>Charger le son par défaut</Text>
      </Pressable>
      {isLoadingDefault && <ActivityIndicator style={styles.sceneLoader} />}
    </View>
  );

  const RecordingsRoute = () => (
    <View style={styles.scene}>
      <Text style={styles.sceneTitle}>Enregistrements</Text>
      <FlatList
        data={recordings}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={<Text style={styles.emptyText}>Aucun enregistrement disponible.</Text>}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <View style={styles.recordItem}>
            <View style={styles.recordItemText}>
              <Text style={styles.recordName}>{item.name}</Text>
              <Text style={styles.recordMeta}>{new Date(item.date).toLocaleString()}</Text>
            </View>
            <Pressable
              style={styles.selectButton}
              onPress={() => handleSelectRecording(item.uri, item.name)}
            >
              <Text style={styles.selectButtonLabel}>Sélectionner</Text>
            </Pressable>
          </View>
        )}
      />
    </View>
  );

  const FilesRoute = () => (
    <View style={styles.scene}>
      <Text style={styles.sceneTitle}>Fichiers</Text>
      <Text style={styles.sceneText}>
        Ouvre l’explorateur natif pour choisir un fichier audio sur le téléphone.
      </Text>
      <Pressable style={styles.sceneButton} onPress={() => void handlePickFile()}>
        <Text style={styles.sceneButtonLabel}>Choisir un fichier audio</Text>
      </Pressable>
    </View>
  );

  const renderScene = ({ route }: { route: Route }) => {
    switch (route.key) {
      case 'default':
        return <DefaultRoute />;
      case 'recordings':
        return <RecordingsRoute />;
      case 'files':
        return <FilesRoute />;
      default:
        return null;
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.container}>
        <Text style={styles.title}>Transfert de Timbre RAVE</Text>

        <View style={{ marginBottom: 40, marginTop: 40 }}>
          {renderSourceModels()}
        </View>

        <TabView
          navigationState={{ index: tabIndex, routes: ROUTES }}
          renderScene={renderScene}
          onIndexChange={setTabIndex}
          initialLayout={{ width: layout.width }}
          commonOptions={{
            label: ({ route, color }) => (
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={{ color, fontSize: 13, fontWeight: '600', paddingHorizontal: 4 }}
              >
                {route.title}
              </Text>
            )
          }}
          renderTabBar={(props) => (
            <TabBar
              {...props}
              style={styles.tabBar}
              indicatorStyle={styles.tabIndicator}
              tabStyle={styles.tabStyle}
              activeColor="#0f172a"
              inactiveColor="#64748b"
            />
          )}
        />

        <View style={styles.footer}>
          <Text style={styles.footerTitle}>{currentSelectionLabel}</Text>
          <Text style={styles.footerSubtitle}>
            {selectedAudioUri ? 'Source prête pour écoute avant envoi au serveur.' : 'Aucune source sélectionnée'}
          </Text>

          <View style={styles.playerBlock}>
            <View style={styles.playerRow}>
              <Text style={styles.playerLabel}>Original</Text>
              <Pressable
                style={[styles.playerButton, !selectedAudioUri && styles.playerButtonDisabled]}
                onPress={() => void playOrPause(selectedAudioUri, originalSoundRef, setOriginalPlayback)}
                disabled={!selectedAudioUri}
              >
                <Text style={styles.playerButtonLabel}>
                  {originalPlayback.playing ? 'Pause' : 'Play/Pause'}
                </Text>
              </Pressable>
            </View>

            <View style={styles.playerRow}>
              <Text style={styles.playerLabel}>Transformed</Text>
              <Pressable
                style={[styles.playerButton, !transformedAudioUri && styles.playerButtonDisabled]}
                onPress={() => void playOrPause(transformedAudioUri, transformedSoundRef, setTransformedPlayback)}
                disabled={!transformedAudioUri}
              >
                <Text style={styles.playerButtonLabel}>
                  {transformedPlayback.playing ? 'Pause' : 'Play/Pause'}
                </Text>
              </Pressable>
            </View>
          </View>

          <Pressable
            style={[styles.transferButton, !canTransfer && styles.transferButtonDisabled]}
            onPress={() => void handleTransfer()}
            disabled={!canTransfer}
          >
            <Text style={styles.transferButtonLabel}>Transférer le timbre (Envoyer au serveur)</Text>
          </Pressable>

          {isProcessing && <ActivityIndicator style={styles.processingIndicator} />}
        </View>
      </View>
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
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    textAlign: 'center',
    color: '#0f172a',
    paddingTop: 12,
    paddingBottom: 10,
  },
  modelStrip: {
    paddingHorizontal: 12,
    gap: 8,
    alignItems: 'center',
  },
  modelChip: {
    backgroundColor: '#e2e8f0',
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 12,
    marginRight: 8,
  },
  modelChipActive: {
    backgroundColor: '#0f172a',
  },
  modelChipText: {
    color: '#0f172a',
    fontWeight: '700',
    fontSize: 12,
  },
  modelChipTextActive: {
    color: '#fff',
  },
  modelEmptyText: {
    color: '#64748b',
    fontSize: 13,
  },
  tabBar: {
    backgroundColor: '#e2e8f0',
  },
  tabIndicator: {
    backgroundColor: '#0f172a',
  },
  tabStyle: {
    paddingVertical: 0,
  },
  scene: {
    flex: 1,
    padding: 16,
  },
  sceneTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 10,
  },
  sceneText: {
    fontSize: 14,
    color: '#475569',
    lineHeight: 20,
    marginBottom: 14,
  },
  sceneButton: {
    backgroundColor: '#2563eb',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  sceneButtonLabel: {
    color: '#fff',
    fontWeight: '700',
  },
  sceneLoader: {
    marginTop: 12,
  },
  listContent: {
    paddingBottom: 24,
  },
  emptyText: {
    color: '#64748b',
    textAlign: 'center',
    marginTop: 18,
  },
  recordItem: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  recordItemText: {
    flex: 1,
  },
  recordName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0f172a',
  },
  recordMeta: {
    marginTop: 3,
    fontSize: 12,
    color: '#64748b',
  },
  selectButton: {
    backgroundColor: '#16a34a',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  selectButtonLabel: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 12,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: '#cbd5e1',
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  footerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
  },
  footerSubtitle: {
    marginTop: 4,
    fontSize: 13,
    color: '#475569',
  },
  playerBlock: {
    marginTop: 12,
    gap: 10,
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  playerLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  playerButton: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  playerButtonDisabled: {
    opacity: 0.45,
  },
  playerButtonLabel: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 12,
  },
  transferButton: {
    marginTop: 14,
    backgroundColor: '#2563eb',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  transferButtonDisabled: {
    opacity: 0.45,
  },
  transferButtonLabel: {
    color: '#fff',
    fontWeight: '800',
    textAlign: 'center',
  },
  processingIndicator: {
    marginTop: 12,
  },
});