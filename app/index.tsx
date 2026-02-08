import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { Textarea } from '@/components/ui/textarea';
import { Stack } from 'expo-router';
import { useColorScheme } from 'nativewind';
import * as React from 'react';
import { Tabs } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet} from 'react-native';

import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  View,
  Image,
  Linking,
  ActivityIndicator,
  Modal,
  TouchableOpacity,
  Alert
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Contacts from 'expo-contacts';
import * as SMS from 'expo-sms'; // <--- IMPORT SMS
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Settings, X } from 'lucide-react-native';
import { generateMessage } from '@/services/ai'; // <--- IMPORT YOUR BACKEND

const SCREEN_OPTIONS = {
  title: 'Rephrase',
  headerTransparent: false,
};

const DEMOGRAPHIC_OPTIONS = [
  { label: 'Gen-Z (15-20)', color: 'bg-blue-100 text-blue-800' },
  { label: 'Millenial (30-40)', color: 'bg-green-100 text-green-800' },
  { label: 'Polite (60+)', color: 'bg-pink-100 text-pink-800' },
  { label: 'Professional', color: 'bg-gray-100 text-gray-800' }, // Added for default
];

const STORAGE_KEY = 'contact_demographics_v1';

type ContactItem = {
  id: string;
  name: string;
  avatar?: string;
  demographic: string; 
  role?: string; 
  phoneNumbers?: Contacts.PhoneNumber[]; // <--- Need phone numbers
};

const DemographicBadge = ({ type }: { type: string }) => {
  const option = DEMOGRAPHIC_OPTIONS.find(o => o.label === type);
  const colorClass = option ? option.color : 'bg-slate-100 text-slate-500';
  return (
    <View className={`px-2 py-0.5 rounded-full ${colorClass.split(' ')[0]}`}>
      <Text className={`text-[10px] font-medium ${colorClass.split(' ')[1]}`}>
        {type}
      </Text>
    </View>
  );
};

export default function Screen() {
  const { colorScheme } = useColorScheme();
  
  const [permissionStatus, setPermissionStatus] = React.useState<string | null>(null);
  const [contacts, setContacts] = React.useState<ContactItem[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isGenerating, setIsGenerating] = React.useState(false); // New loading state for AI
  
  const [message, setMessage] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [selectedContactIds, setSelectedContactIds] = React.useState<Set<string>>(new Set());
  const [editingContactId, setEditingContactId] = React.useState<string | null>(null);

  React.useEffect(() => {
    (async () => {
      const { status } = await Contacts.getPermissionsAsync();
      setPermissionStatus(status);
      if (status === 'granted') loadContacts();
    })();
  }, []);

  const requestPermission = async () => {
    const { status } = await Contacts.requestPermissionsAsync();
    setPermissionStatus(status);
    if (status === 'granted') loadContacts();
    else if (status === 'denied') Linking.openSettings();
  };

  const loadContacts = async () => {
    setIsLoading(true);
    try {
      // Requested PhoneNumbers field as well
      const { data } = await Contacts.getContactsAsync({
        fields: [Contacts.Fields.PhoneNumbers, Contacts.Fields.Image],
        sort: Contacts.SortTypes.FirstName
      });

      const savedDataJson = await AsyncStorage.getItem(STORAGE_KEY);
      const savedDemographics = savedDataJson ? JSON.parse(savedDataJson) : {};

      if (data.length > 0) {
        const formattedContacts: ContactItem[] = data.map(c => ({
          id: c.id ?? Math.random().toString(),
          name: c.name || 'Unknown Contact',
          avatar: c.image?.uri,
          demographic: savedDemographics[c.id] || 'Professional', // Default to Professional
          role: 'Phone Contact',
          phoneNumbers: c.phoneNumbers
        })).filter(c => c.name !== 'Unknown Contact' && c.phoneNumbers && c.phoneNumbers.length > 0);
        
        setContacts(formattedContacts);
      }
    } catch (e) {
      console.error("Failed to load contacts", e);
    }
    setIsLoading(false);
  };

  const updateDemographic = async (newDemographic: string) => {
    if (!editingContactId) return;

    const updatedContacts = contacts.map(c => 
      c.id === editingContactId ? { ...c, demographic: newDemographic } : c
    );
    setContacts(updatedContacts);
    
    try {
      const mapToSave = updatedContacts.reduce((acc, curr) => {
        if (curr.demographic !== 'Unknown') {
          acc[curr.id] = curr.demographic;
        }
        return acc;
      }, {} as Record<string, string>);

      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(mapToSave));
    } catch (e) {
      console.error("Failed to save demographic", e);
    }

    setEditingContactId(null); 
  };

  const filteredContacts = contacts.filter(c => 
    c.name.toLowerCase().includes(search.toLowerCase())
  );

  const toggleSelection = (id: string) => {
    const next = new Set(selectedContactIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedContactIds(next);
  };

  // --- CORE LOGIC: SENDING ---

  const handleSend = async () => {
    const isAvailable = await SMS.isAvailableAsync();
    if (!isAvailable) {
      Alert.alert("Error", "SMS is not available on this device");
      return;
    }

    setIsGenerating(true);

    // 1. Filter selected contacts
    const targets = contacts.filter(c => selectedContactIds.has(c.id));

    // 2. Group by Demographic
    // Structure: { 'Gen-Z': [Contact1, Contact2], 'Polite': [Contact3] }
    const groups: Record<string, ContactItem[]> = {};
    targets.forEach(t => {
      if (!groups[t.demographic]) groups[t.demographic] = [];
      groups[t.demographic].push(t);
    });

    try {
      // 3. Generate messages for each group via Backend
      // We map the groups to promises to fetch them in parallel
      const groupKeys = Object.keys(groups);
      
      for (const demographic of groupKeys) {
        const recipients = groups[demographic];
        
        // Call our "Backend"
        const aiMessage = await generateMessage(message, demographic);

        // Get phone numbers
        const phoneNumbers = recipients
            .map(c => c.phoneNumbers?.[0]?.number)
            .filter(Boolean) as string[];

        if (phoneNumbers.length === 0) continue;

        // 4. Send SMS
        // Note: We await the result. The user has to return to the app 
        // to trigger the next loop if there are multiple demographics.
        await SMS.sendSMSAsync(phoneNumbers, aiMessage);
      }

    } catch (error) {
      Alert.alert("Error", "Failed to generate or send messages.");
      console.error(error);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
  <View style={{ flex: 1 }}>
    {/* Smoother, more professional gradient colors */}
    <LinearGradient
      colors={['#1e293b', '#312e81', '#000000']}
      style={StyleSheet.absoluteFillObject}
    />

    <KeyboardAvoidingView 
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'} 
      className="flex-1"
    >
      <SafeAreaView className="flex-1 px-4">
        {/* Header Section */}
        <View className="py-6">
          <Text className="text-3xl font-bold text-white tracking-tight">Rephrase</Text>
          <Text className="text-indigo-200 opacity-80">Transform your messages instantly</Text>
        </View>

        <View className="flex-1 gap-6">
          {/* Input Section - Frosted Glass Look */}
          <View className="gap-2">
            <Text className="text-xs font-bold text-indigo-300 uppercase tracking-widest ml-1">
              Original Message
            </Text>
            <View className="bg-white/10 rounded-2xl border border-white/20 overflow-hidden">
              <Textarea 
                placeholder="Type your draft here..."
                placeholderTextColor="#94a3b8"
                value={message}
                onChangeText={setMessage}
                className="min-h-[120px] text-white p-4 bg-transparent"
              />
            </View>
          </View>

          {/* Contacts Section */}
          <View className="flex-1 gap-3">
            <View className="flex-row justify-between items-center px-1">
              <Text className="text-xs font-bold text-indigo-300 uppercase tracking-widest">
                Recipients
              </Text>
              <Text className="text-indigo-200 text-xs">
                {selectedContactIds.size} selected
              </Text>
            </View>

            <Input 
              placeholder="Search contacts..." 
              placeholderTextColor="#94a3b8"
              value={search}
              onChangeText={setSearch}
              className="bg-white/10 border-white/20 text-white rounded-xl h-12 px-4"
            />

            {isLoading ? (
              <ActivityIndicator size="large" color="#6366f1" className="mt-10" />
            ) : (
              <FlatList
                data={filteredContacts}
                keyExtractor={(item) => item.id}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ gap: 10, paddingBottom: 20 }}
                renderItem={({ item }) => {
                  const isSelected = selectedContactIds.has(item.id);
                  return (
                    <Pressable 
                      onPress={() => toggleSelection(item.id)}
                      // Glass effect for cards
                      className={`flex-row items-center p-3 rounded-2xl border ${
                        isSelected 
                          ? 'border-indigo-400 bg-indigo-500/20' 
                          : 'border-white/10 bg-white/5'
                      }`}
                    >
                      {item.avatar ? (
                        <Image source={{ uri: item.avatar }} className="w-12 h-12 rounded-full mr-4 border-2 border-white/20" />
                      ) : (
                        <View className="w-12 h-12 rounded-full mr-4 bg-indigo-900/50 items-center justify-center border-2 border-white/10">
                          <Text className="text-indigo-200 font-bold">{item.name.charAt(0)}</Text>
                        </View>
                      )}
                      
                      <View className="flex-1">
                        <Text className="font-semibold text-white text-base" numberOfLines={1}>{item.name}</Text>
                        <View className="flex-row mt-1">
                           <DemographicBadge type={item.demographic} />
                        </View>
                      </View>

                      <TouchableOpacity 
                        onPress={() => setEditingContactId(item.id)}
                        className="p-2 bg-white/10 rounded-full"
                      >
                        <Settings size={18} color="#cbd5e1" />
                      </TouchableOpacity>
                    </Pressable>
                  );
                }}
              />
            )}
          </View>

          {/* Action Button */}
          <View className="pb-8">
            <TouchableOpacity 
              disabled={selectedContactIds.size === 0 || message.trim().length === 0 || isGenerating}
              onPress={handleSend}
              activeOpacity={0.8}
              className={`h-16 rounded-2xl items-center justify-center shadow-lg ${
                selectedContactIds.size > 0 ? 'bg-indigo-600' : 'bg-white/5'
              }`}
            >
              {isGenerating ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text className={`font-bold text-lg ${selectedContactIds.size > 0 ? 'text-white' : 'text-white/20'}`}>
                  {selectedContactIds.size > 0 ? `Send to ${selectedContactIds.size} Contacts` : 'Select Recipients'}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    </KeyboardAvoidingView>
  </View>
);
}
const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  background: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: 0,
      height: '100%',
    },

  text: {
    color: 'black',
    fontSize: 24,
    fontWeight: 'bold',
    backgroundColor: 'transparent',
  },

});