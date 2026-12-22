import { gql } from "@apollo/client";

export const PFP_MUTATION = gql`
  mutation UpdateProfile($data: UpdateProfileInput!) {
    updateProfile(data: $data) {
      id
      name
      pfp
      bio
      type
    }
  }
`;

export const CREATE_BUSINESS = gql`
  mutation CreateBusiness($data: BusinessCreateInput!) {
    createBusiness(data: $data) {
      id
      name
      avatar
      description
      type
      site
      email
      number
      isShop
      visits
      ratings
      authorId
      location {
        id
        latitude
        longitude
        address
      }
      author {
        id
        name
        email
      }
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
    }
  }
`;

export const CREATE_REVIEW = gql`
  mutation CreateReview($businessId: Int!, $rating: Int!, $comment: String) {
    createReview(businessId: $businessId, rating: $rating, comment: $comment) {
      id
      rating
      comment
      createdAt
      updatedAt
      user {
        id
        name
      }
      business {
        id
        name
        ratings
      }
    }
  }
`;

export const CREATE_POST = gql`
  mutation CreateBusinessPost(
    $businessId: Int!
    $data: PostCreateInBusinessInput!
  ) {
    createBusinessPost(businessId: $businessId, data: $data) {
      id
      title
      published
      media
      type
      tags
      business {
        id
        name
      }
      author {
        id
        name
      }
    }
  }
`;

export const UPDATE_LOCATION = gql`
  mutation UpdateLocation(
    $latitude: Float!
    $longitude: Float!
    $address: String
  ) {
    updateLocation(
      data: { latitude: $latitude, longitude: $longitude, address: $address }
    ) {
      id
      latitude
      longitude
      address
    }
  }
`;

export const LIKE_POST = gql`
  mutation LikePost($postId: Int!) {
    likePost(postId: $postId) {
      id
      likesCount
      isLikedByMe
    }
  }
`;

export const UNLIKE_POST = gql`
  mutation UnlikePost($postId: Int!) {
    unlikePost(postId: $postId) {
      id
      likesCount
      isLikedByMe
    }
  }
`;

export const MARK_NOTIFICATIONS_READ = gql`
  mutation MarkNotificationsRead {
    markNotificationsRead
  }
`;

export const CREATE_CHECKIN = gql`
  mutation CreateCheckIn($businessId: Int!, $latitude: Float, $longitude: Float) {
    createCheckIn(businessId: $businessId, latitude: $latitude, longitude: $longitude) {
      id
      createdAt
      updatedAt
      userId
      businessId
      user {
        id
        name
        email
      }
      business {
        id
        name
      }
    }
  }
`;

export const ADD_BUSINESS_TAG = gql`
  mutation AddBusinessTag($businessId: Int!, $causeTagId: Int!, $sourceNote: String) {
    addBusinessTag(businessId: $businessId, causeTagId: $causeTagId, sourceNote: $sourceNote) {
      id
      status
      confirmCount
      disputeCount
      sourceNote
      tag {
        id
        name
        icon
      }
      myVote {
        id
        vote
      }
    }
  }
`;

export const CREATE_CAUSE_TAG = gql`
  mutation CreateCauseTag($name: String!, $group: CauseTagGroup!, $description: String, $icon: String) {
    createCauseTag(name: $name, group: $group, description: $description, icon: $icon) {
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

export const VOTE_ON_TAG = gql`
  mutation VoteOnTag($businessTagId: Int!, $vote: VoteType!) {
    voteOnTag(businessTagId: $businessTagId, vote: $vote) {
      id
      status
      confirmCount
      disputeCount
      myVote {
        id
        vote
      }
    }
  }
`;

export const FOLLOW_CAUSE = gql`
  mutation FollowCause($causeTagId: Int!) {
    followCause(causeTagId: $causeTagId) {
      id
      followersCount
      isFollowingCause
    }
  }
`;

export const UNFOLLOW_CAUSE = gql`
  mutation UnfollowCause($causeTagId: Int!) {
    unfollowCause(causeTagId: $causeTagId) {
      id
      followersCount
      isFollowingCause
    }
  }
`;

export const UPDATE_PUSH_TOKEN = gql`
  mutation UpdatePushToken($pushToken: String) {
    updatePushToken(pushToken: $pushToken) {
      id
    }
  }
`;

export const SUBMIT_CLAIM = gql`
  mutation SubmitClaim($businessId: Int!, $verifyEmail: String, $verifyPhone: String, $proofNote: String) {
    submitClaim(
      businessId: $businessId
      verifyEmail: $verifyEmail
      verifyPhone: $verifyPhone
      proofNote: $proofNote
    ) {
      id
      status
      verifyEmail
      verifyPhone
      proofNote
      createdAt
      reviewedAt
    }
  }
`;

export const DELETE_REVIEW = gql`
  mutation DeleteReview($reviewId: Int!) {
    deleteReview(reviewId: $reviewId) {
      id
    }
  }
`;

export const DELETE_BUSINESS = gql`
  mutation DeleteBusiness($businessId: Int!) {
    deleteBusiness(businessId: $businessId) {
      id
    }
  }
`;

export const FOLLOW_BUSINESS = gql`
  mutation FollowBusiness($businessId: Int!) {
    followBusiness(businessId: $businessId) { id followersCount isFollowingBusiness }
  }
`;

export const UNFOLLOW_BUSINESS = gql`
  mutation UnfollowBusiness($businessId: Int!) {
    unfollowBusiness(businessId: $businessId) { id followersCount isFollowingBusiness }
  }
`;

/** Deletes your account and everything personal in it. Returns true. */
export const DELETE_ACCOUNT = gql`
  mutation DeleteAccount {
    deleteAccount
  }
`;
