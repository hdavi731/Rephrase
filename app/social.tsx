import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useColorScheme } from 'nativewind';
import * as React from 'react';
import { useNavigation } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View} from 'react-native';



import {
  ScrollView,
  Image,
  FlatList,
  TouchableOpacity,
  Alert
} from 'react-native';

import { MessageSquare, Users, ThumbsUp, Share2, Plus } from 'lucide-react-native';

type SocialPost = {
  id: string;
  username: string;
  avatar: string;
  content: string;
  likes: number;
  comments: number;
  time: string;
  isLiked: boolean;
};

export default function SocialScreen() {
  const navigation = useNavigation();
  const { colorScheme } = useColorScheme();
  

  React.useLayoutEffect(() => {
    navigation.setOptions({
      title: 'Social Feed',
    });
  }, [navigation]);

  return (
    <View style={styles.container}>
      <LinearGradient
        
        colors={['#ffffffff', '#3c5894ff', '#000000ff']}
        style={styles.background}
      />
      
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