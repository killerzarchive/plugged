import { gql } from "@apollo/client";

export const ME_QUERY = gql`
  query Me {
    me {
      id
      name
      email
      pfp
      visits
      ratings
      points
      bio
      type
      joined
      followersCount
      lastDailyCheckin
      checkins {
        id
        createdAt
        business {
          id
          name
          avatar
          type
          location {
            latitude
            longitude
            address
          }
        }
      }
      reviews {
        id
        rating
        comment
        business {
          id
          name
          avatar
          description
        }
      }
      location {
        longitude
        latitude
        address
      }
      following {
        id
        name
        pfp
        bio
        location {
          latitude
          longitude
          address
        }
        businesses {
          id
          name
          avatar
          description
          type
          followersCount
          ratings
          visits
          location {
            id
            latitude
            longitude
            address
          }
          author {
            id
            name
            pfp
          }
          displayPosts {
            id
            media
          }
          posts {
            id
            title
            media
            type
            createdAt
            author {
              id
              name
              pfp
            }
          }
        }
        posts {
          id
          title
          content
          media
          type
          createdAt
          likesCount
          isLikedByMe
          author {
            id
            name
            pfp
          }
          business {
            id
            name
            type
            createdAt
            avatar
            description
            location {
              id
              latitude
              longitude
              address
            }
          }
        }
      }
      followingBusinesses {
        id
        name
        avatar
        description
        followersCount
        checkins {
          id
        }
        type
        createdAt
        visits
        ratings
        location {
          id
          latitude
          longitude
          address
        }
        posts {
          id
          title
          content
          media
          type
          createdAt
          likesCount
          isLikedByMe
          author {
            id
            name
            pfp
          }
          business {
            id
            name
            type
            avatar
            description
            location {
              id
              latitude
              longitude
              address
            }
          }
        }
      }
      followingCauses {
        id
        name
        icon
        followersCount
      }
      businesses {
        id
        name
        type
        avatar
        description
        createdAt
        ratings
        posts {
          id
          title
          media
          type
          createdAt
        }
        location {
          id
          latitude
          longitude
          address
        }
      }

      posts {
        id
        title
        media
        type
        createdAt
      }
    }
  }
`;

export const FOLLOWING_BUSINESSES = gql`
  query FollowingBusinesses($skip: Int, $take: Int) {
    followerBusinesses(skip: $skip, take: $take) {
      id
      name
      avatar
      description
      createdAt
      type
      visits
      ratings
      location {
        id
        latitude
        longitude
        address
      }
      author {
        id
        name
        pfp
      }
      posts {
        id
        title
        content
        media
        type
        createdAt
        likesCount
        isLikedByMe
        author {
          id
          name
          pfp
        }
        business {
          id
          name
          type
          avatar
          description
          createdAt
          location {
            id
            latitude
            longitude
            address
          }
        }
      }
    }
  }
`;

export const FOLLOWING_CHECKINS = gql`
  query FollowerRecentCheckins($skip: Int, $take: Int) {
    followerRecentCheckins(skip: $skip, take: $take) {
      id
      createdAt
      user {
        id
        name
        pfp
      }
      business {
        id
        name
        avatar
        description
        location {
          latitude
          longitude
          address
        }
      }
    }
  }
`;
export const FOLLOWING_FEED = gql`
  query FollowingFeed($skip: Int, $take: Int) {
    followerFeed(skip: $skip, take: $take) {
      id
      title
      content
      media
      type
      createdAt
      likesCount
      isLikedByMe
      business {
        id
        name
        type
        avatar
        description
        location {
          id
          latitude
          longitude
          address
        }
      }
      author {
        id
        name
        pfp
      }
    }
  }
`;

export const CAUSE_FEED = gql`
  query CauseFeed($skip: Int, $take: Int) {
    causeFeed(skip: $skip, take: $take) {
      id
      title
      content
      media
      type
      createdAt
      likesCount
      isLikedByMe
      business {
        id
        name
        avatar
        location {
          id
          latitude
          longitude
          address
        }
      }
      author {
        id
        name
        pfp
      }
    }
  }
`;

export const GET_FOLLOWING = gql`
  query GetFollowing($userId: String!) {
    user(id: $userId) {
      id
      following {
        id
        name
        pfp
        bio
      }
    }
  }
`;

export const SEARCH_QUERY = gql`
  query SearchUsers($searchString: String!, $skip: Int, $take: Int) {
    searchUsers(searchString: $searchString, skip: $skip, take: $take) {
      id
      name
      pfp
      bio
      followersCount
      isFollowingUser
      reviews {
        id
        business {
          id
          name
          avatar
        }
      }
      posts {
        id
        title
        media
        type
        createdAt
      }
    }
  }
`;

export const LEADERBOARD_BUSINESSES = gql`
  query LeaderboardBusinesses {
    leaderboardBusinesses {
      id
      name
      avatar
      type
      points
      visits
      followersCount
      followers {
        id
        name
        pfp
      }
      location {
        id
        latitude
        longitude
        address
      }
      checkins {
        id
        createdAt
      }
      posts {
        id
        media
        createdAt
        author {
          id
          name
          pfp
        }
      }
    }
  }
`;

export const LEADERBOARD_BUSINESSES_BY_POINTS = gql`
  query LeaderboardBusinessesByPoints($period: String, $take: Int) {
    leaderboardBusinessesByPoints(period: $period, take: $take) {
      periodPoints
      business {
        id
        name
        avatar
        type
        points
        visits
        location {
          id
          latitude
          longitude
          address
        }
        tags {
          id
          status
          causeTagId
          tag {
            id
            name
          }
        }
        checkins {
          id
          createdAt
        }
        displayPosts {
          id
          media
        }
      }
    }
  }
`;

export const LEADERBOARD_USERS_BY_POINTS = gql`
  query LeaderboardUsersByPoints($period: String, $take: Int) {
    leaderboardUsersByPoints(period: $period, take: $take) {
      periodPoints
      user {
        id
        name
        pfp
        points
        visits
        followersCount
        businesses { id }
        reviews { id }
        posts { id }
        location {
          latitude
          longitude
          address
        }
      }
    }
  }
`;

export const DAILY_CHECKIN = gql`
  mutation DailyCheckin {
    dailyCheckin {
      id
      points
      lastDailyCheckin
    }
  }
`;

export const ALL_BUSINESSES = gql`
  query AllBusinesses {
    allBusinesses {
      id
      name
      avatar
      createdAt
      claimed
      description
      type
      tags {
        id
        status
        causeTagId
        tag {
          id
          name
          icon
        }
      }
      location {
        id
        latitude
        longitude
        address
      }
      ratings
      visits
      points
      followersCount
      isFollowingBusiness
      checkins {
        id
        createdAt
        user {
          id
          name
          pfp
        }
      }
      displayPosts {
        id
        media
      }
      posts {
        id
        title
        content
        media
        type
        createdAt
        likesCount
        isLikedByMe
        author {
          id
          name
          pfp
        }
        mediaType
        poster
        via {
          id
          media
          mediaType
          poster
          author {
            id
            name
          }
        }
      }
    }
  }
`;

export const SEARCH_POSTS = gql`
  query SearchPosts($searchString: String!, $skip: Int, $take: Int) {
    searchPosts(searchString: $searchString, skip: $skip, take: $take) {
      id
      title
      content
      media
      type
      createdAt
      likesCount
      isLikedByMe
      author {
        id
        name
        pfp
      }
      business {
        id
        name
        type
        avatar
        description
        location {
          id
          latitude
          longitude
          address
        }
      }
    }
  }
`;

export const TOP_SEARCH_POSTS = gql`
  query TopSearchPosts($searchString: String!, $skip: Int, $take: Int) {
    topSearchPosts(searchString: $searchString, skip: $skip, take: $take) {
      id
      title
      content
      media
      type
      createdAt
      likesCount
      isLikedByMe
      author {
        id
        name
        pfp
      }
      business {
        id
        name
        type
        avatar
        description
        location {
          id
          latitude
          longitude
          address
        }
      }
    }
  }
`;

export const GENERAL_SEARCH_POSTS = gql`
  query GeneralSearchPosts($searchString: String!, $skip: Int, $take: Int) {
    generalSearchPosts(searchString: $searchString, skip: $skip, take: $take) {
      id
      title
      content
      media
      type
      createdAt
      likesCount
      isLikedByMe
      author {
        id
        name
        pfp
      }
      business {
        id
        name
        type
        avatar
        description
        location {
          id
          latitude
          longitude
          address
        }
      }
    }
  }
`;

export const GET_POST = gql`
  query GetPost($id: Int!) {
    postById(id: $id) {
      id
      title
      likesCount
      isLikedByMe
      author {
        id
        name
        pfp
      }
    }
  }
`;

export const UNREAD_NOTIFICATION_COUNT = gql`
  query UnreadNotificationCount {
    unreadNotificationCount
  }
`;

export const MY_NOTIFICATIONS = gql`
  query MyNotifications($skip: Int, $take: Int) {
    myNotifications(skip: $skip, take: $take) {
      id
      createdAt
      read
      type
      message
      actorId
      businessId
      postId
      actor {
        id
        name
        pfp
      }
      business {
        id
        name
        avatar
      }
    }
    unreadNotificationCount
  }
`;

export const CAUSE_TAGS = gql`
  query CauseTags {
    causeTags {
      id
      name
      description
      icon
      group
      followersCount
      isFollowingCause
    }
  }
`;
