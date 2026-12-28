import { Linking, Text } from 'react-native';

const open = (p) => Linking.openURL('https://zsazsy.com/' + p);

export default function LegalLinks({ t, lead }) {
  const link = { color: t.brand, textDecorationLine: 'underline' };
  return (
    <Text style={{ color: t.muted, fontSize: 13, textAlign: 'center', marginTop: 8 }}>
      {lead ? lead + ' ' : ''}
      <Text style={link} onPress={() => open('terms')}>Terms</Text>
      {' · '}
      <Text style={link} onPress={() => open('privacy')}>Privacy</Text>
      {lead ? '' : '  ·  Golden4 LLC'}
    </Text>
  );
}
