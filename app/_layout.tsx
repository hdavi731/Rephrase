import '@/global.css';

import { NAV_THEME } from '@/lib/theme';
import { ThemeProvider } from '@react-navigation/native';
import { PortalHost } from '@rn-primitives/portal';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'nativewind';
import { Tabs } from 'expo-router';
import {Ionicons} from '@expo/vector-icons';

export {
  
  ErrorBoundary,
} from 'expo-router';

export default function TabsLayout() {
  const { colorScheme } = useColorScheme();
``
  return (
    <ThemeProvider value={NAV_THEME[colorScheme ?? 'light']}>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      <Tabs
        
      screenOptions={{
      tabBarStyle: { 
      backgroundColor: '#000000ff', 
      borderTopColor: '#333',     
      paddingBottom: 5,           
      height: 60,
    },
    tabBarActiveTintColor: '#fff',   
    tabBarInactiveTintColor: '#393030ff', 
    headerShown: false,             
       }}
        >
        <Tabs.Screen
          name="index"
          options={{ title: 'Rephrase',
            headerTransparent: false,
            tabBarIcon: ({ color, size}) => (
            <Ionicons name="apps" size={20} color={color} />)
           }}
        />
        <Tabs.Screen
          name="social"
          options={{title: 'Socials',
          tabBarIcon: ({ color }) => (
          <Ionicons name="home" size={20} color={color} />)
          }}
          />
        <Tabs.Screen
          name="+not-found"
          options={{ href: null, headerShown: false }}
        />
      </Tabs>
      <PortalHost />
    </ThemeProvider>
  );
}

