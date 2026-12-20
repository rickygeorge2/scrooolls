'use client';
import { supabase } from './supabaseClient';

export async function myBookmarks(userId) {
  const { data } = await supabase.from('bookmarks').select('story_id').eq('user_id', userId);
  return new Set((data || []).map((r) => r.story_id));
}

export async function setBookmark(userId, storyId, on) {
  if (on) await supabase.from('bookmarks').upsert({ user_id: userId, story_id: storyId }, { onConflict: 'user_id,story_id', ignoreDuplicates: true });
  else await supabase.from('bookmarks').delete().eq('user_id', userId).eq('story_id', storyId);
}

export async function savedStories(userId) {
  const { data } = await supabase.from('bookmarks').select('created_at, stories(*)').eq('user_id', userId).order('created_at', { ascending: false }).limit(200);
  return (data || []).map((r) => r.stories).filter((s) => s && s.status === 'published');
}
