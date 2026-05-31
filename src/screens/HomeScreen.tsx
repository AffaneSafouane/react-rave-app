import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  Button,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '../store';
import { setServer } from '../store/slices/serverSlice';
import { testServerConnection } from '../services/api';

export default function HomeScreen() {
  const server = useSelector((s: RootState) => s.server);
  const dispatch = useDispatch();

  const [ip, setIp] = useState(server.host || '');
  const [port, setPort] = useState(server.port || '');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    setIp(server.host || '');
    setPort(server.port || '');
  }, [server.host, server.port]);

  const handleSave = () => {
    dispatch(setServer({ host: ip, port: port }));
    setResult(null);
  };

  const handleTest = async () => {
    setLoading(true);
    setResult(null);
    try {
      const res = await testServerConnection(ip, port, 5000);
      if (res.ok) {
        setResult({ ok: true, message: `Connexion réussie (${res.status})` });
        dispatch(setServer({ host: ip.trim(), port: port.trim() }));
      } else {
        setResult({ ok: false, message: res.error || 'Échec de la connexion' });
      }
    } catch (err: any) {
      setResult({ ok: false, message: err?.message || 'Erreur inconnue' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.select({ ios: 'padding', android: undefined })}
      >
        <View style={styles.form}>
          <Text style={styles.label}>Adresse IP</Text>
          <TextInput
            value={ip}
            onChangeText={setIp}
            placeholder="192.168.1.10"
            keyboardType="default"
            style={styles.input}
            autoCapitalize="none"
          />

          <Text style={styles.label}>Port</Text>
          <TextInput
            value={port}
            onChangeText={setPort}
            placeholder="5000"
            keyboardType="numeric"
            style={styles.input}
          />

          <View style={styles.buttonRow}>
            <View style={styles.buttonWrap}>
              <Button title="Enregistrer" onPress={handleSave} />
            </View>
            <View style={styles.buttonWrap}>
              <Button title="Tester la connexion" onPress={handleTest} />
            </View>
          </View>

          {loading && <ActivityIndicator style={styles.indicator} />}

          {result && (
            <Text style={[styles.result, { color: result.ok ? 'green' : 'red' }]}>
              {result.message}
            </Text>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#fff',
  },
  container: {
    flex: 1,
  },
  form: {
    padding: 20,
  },
  label: {
    fontSize: 14,
    marginBottom: 6,
    color: '#222',
  },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 6,
    padding: 10,
    marginBottom: 12,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  buttonWrap: {
    flex: 1,
    marginHorizontal: 6,
  },
  indicator: {
    marginTop: 12,
  },
  result: {
    marginTop: 12,
    fontSize: 14,
  },
});

